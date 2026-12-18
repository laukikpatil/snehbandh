-- Accounts, step 6: balances and hand-over (docs/ACCOUNTS-PRD.md).
--
-- - Closing the books: a super admin closes each month once it is checked
--   and handed to the accountant. Nothing dated in a closed month can then
--   be recorded, cancelled, approved or rejected; mistakes are corrected with
--   a new entry in an open month.
-- - Cash counts: staff enter the cash actually in a cash box; the book
--   balance that day is kept beside it, and a difference needs a note.
-- - Bank statements: staff upload the lines of a bank statement; each line is
--   paired with a recorded line of the same account and amount, close in
--   date. A line can also be paired by hand, unpaired, or set aside with a
--   reason.
-- - money_lines gains line_id: the row each line comes from, so a statement
--   line can be paired with exactly one of them.
-- - handover_lines: every line of every account between two days, with what
--   the accountant needs (method, reference, bill number, GST, bill photo).

-- Every line in every account, now with the row it comes from -------------

drop function public.money_lines(text);

create function public.money_lines(p_facility text)
returns table (
  account_id uuid,
  line_date date,
  amount integer,
  source text,
  source_id uuid,
  description text,
  party text,
  category text,
  recorded_at timestamptz,
  line_id uuid
)
language sql
stable
security definer
set search_path = ''
as $$
  with lines as (
    select e.account_id, e.entry_date as line_date,
           case e.kind when 'income' then e.amount else -e.amount end as amount,
           'entry'::text as source, e.id as source_id, e.description, e.party,
           c.name as category, e.created_at as recorded_at, e.id as line_id
    from public.money_entries e
    left join public.money_categories c on c.id = e.category_id
    where e.facility_id = p_facility and e.status = 'recorded'
    union all
    select e.to_account_id, e.entry_date, e.amount, 'entry', e.id, e.description, e.party, null, e.created_at, e.id
    from public.money_entries e
    where e.facility_id = p_facility and e.status = 'recorded' and e.kind = 'transfer'
    union all
    select case p.method when 'cash' then s.stay_cash_account else s.stay_bank_account end,
           p.paid_on, p.amount, 'stay_payment', p.id, p.receipt_number, p.payer_name, null, p.created_at, p.id
    from public.payments p
    join public.accounts_settings s on s.facility_id = p.facility_id
    where p.facility_id = p_facility and p.status = 'issued'
    union all
    select bp.account_id, bp.paid_on, -bp.amount, 'bill_payment', b.id, b.description, b.vendor, c.name,
           bp.created_at, bp.id
    from public.bill_payments bp
    join public.bills b on b.id = bp.bill_id
    join public.money_categories c on c.id = b.category_id
    where bp.facility_id = p_facility and bp.status = 'paid'
    union all
    select sa.account_id, sa.paid_on, -sa.net, 'salary', sa.id, to_char(sa.month, 'YYYY-MM'), em.name, null,
           sa.created_at, sa.id
    from public.salaries sa
    join public.employees em on em.id = sa.employee_id
    where sa.facility_id = p_facility and sa.status = 'paid' and sa.net > 0
    union all
    select ad.account_id, ad.given_on, -ad.amount, 'advance', ad.employee_id, ad.note, em.name, null,
           ad.created_at, ad.id
    from public.staff_advances ad
    join public.employees em on em.id = ad.employee_id
    where ad.facility_id = p_facility and ad.status = 'paid'
  )
  select l.*
  from lines l
  join public.money_accounts a on a.id = l.account_id
  where l.line_date >= a.opening_date
$$;

revoke execute on function public.money_lines(text) from public, anon, authenticated;

-- The cash book now also gives each line's line_id.
create or replace function public.cash_book(p_account uuid, p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  account public.money_accounts;
  opening bigint;
  result jsonb;
begin
  if not public.is_accounts_staff() then
    raise exception 'Only accounts staff can read the cash book' using errcode = '42501';
  end if;
  select * into account from public.money_accounts where id = p_account;
  if not found then
    return null;
  end if;

  select account.opening_balance + coalesce(sum(l.amount), 0) into opening
  from public.money_lines(account.facility_id) l
  where l.account_id = p_account and l.line_date < p_from;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.line_date, r.recorded_at, r.source_id), '[]'::jsonb) into result
  from (
    select l.line_date, l.amount, l.source, l.source_id, l.line_id, l.description, l.party, l.category, l.recorded_at,
           opening + sum(l.amount) over (order by l.line_date, l.recorded_at, l.source_id) as balance
    from public.money_lines(account.facility_id) l
    where l.account_id = p_account and l.line_date between p_from and p_to
  ) r;

  return jsonb_build_object(
    'opening', opening,
    'lines', result
  );
end;
$$;

-- Closing the books ---------------------------------------------------------------

-- The last day of the last closed month; null while no month is closed.
alter table public.accounts_settings add column closed_until date;
grant update (closed_until) on public.accounts_settings to authenticated;

-- Months close in order, one month end at a time moving forward, only once
-- the month is over and nothing in it waits for approval.
create function public.accounts_settings_closing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if new.closed_until is not distinct from old.closed_until then
    return new;
  end if;
  if new.closed_until is null or (old.closed_until is not null and new.closed_until < old.closed_until) then
    raise exception 'A closed month cannot be opened again' using errcode = '23514', hint = 'close_backwards';
  end if;
  if new.closed_until <> (date_trunc('month', new.closed_until) + interval '1 month - 1 day')::date then
    raise exception 'Books close at the end of a month' using errcode = '23514', hint = 'close_month_end';
  end if;
  if new.closed_until >= date_trunc('month', today)::date then
    raise exception 'A month can be closed only once it is over' using errcode = '23514', hint = 'close_too_soon';
  end if;
  if exists (select 1 from public.bill_payments x
             where x.facility_id = new.facility_id and x.status = 'waiting_approval' and x.paid_on <= new.closed_until)
     or exists (select 1 from public.salaries x
             where x.facility_id = new.facility_id and x.status = 'waiting_approval' and x.paid_on <= new.closed_until)
     or exists (select 1 from public.staff_advances x
             where x.facility_id = new.facility_id and x.status = 'waiting_approval' and x.given_on <= new.closed_until)
  then
    raise exception 'Payments in that month still wait for approval' using errcode = '23514', hint = 'close_waiting';
  end if;
  return new;
end;
$$;

create trigger accounts_settings_closing
  before update on public.accounts_settings
  for each row execute function public.accounts_settings_closing();

-- Refuses a new line, or a change of status or day, dated in a closed month.
-- The argument names the row's day column.
create function public.refuse_closed_books()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  closed date;
  new_day date := (to_jsonb(new) ->> tg_argv[0])::date;
  old_day date;
begin
  select s.closed_until into closed from public.accounts_settings s where s.facility_id = new.facility_id;
  if closed is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new_day <= closed then
      raise exception 'That month is closed' using errcode = '23514', hint = 'month_closed';
    end if;
    return new;
  end if;
  old_day := (to_jsonb(old) ->> tg_argv[0])::date;
  if ((to_jsonb(new) ->> 'status') is distinct from (to_jsonb(old) ->> 'status') or new_day <> old_day)
     and least(new_day, old_day) <= closed then
    raise exception 'That month is closed' using errcode = '23514', hint = 'month_closed';
  end if;
  return new;
end;
$$;

create trigger closed_books before insert or update on public.money_entries
  for each row execute function public.refuse_closed_books('entry_date');
create trigger closed_books before insert or update on public.payments
  for each row execute function public.refuse_closed_books('paid_on');
create trigger closed_books before insert or update on public.bill_payments
  for each row execute function public.refuse_closed_books('paid_on');
create trigger closed_books before insert or update on public.salaries
  for each row execute function public.refuse_closed_books('paid_on');
create trigger closed_books before insert or update on public.staff_advances
  for each row execute function public.refuse_closed_books('given_on');

-- Cash counts -----------------------------------------------------------------

create table public.cash_counts (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  account_id uuid not null references public.money_accounts (id),
  counted_on date not null,
  counted integer not null check (counted between 0 and 100000000),
  -- The cash book's balance at the end of that day, set when saved.
  book_balance bigint not null default 0,
  difference bigint generated always as (counted - book_balance) stored,
  note text check (note is null or char_length(btrim(note)) between 3 and 300),
  created_by text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  created_at timestamptz not null default now()
);

create index cash_counts_account_idx on public.cash_counts (account_id, counted_on);

create function public.cash_count_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  account public.money_accounts;
begin
  if new.counted_on > today then
    raise exception 'The day cannot be in the future' using errcode = '23514', hint = 'future';
  end if;
  select * into account from public.money_accounts a where a.id = new.account_id;
  if not found or account.facility_id <> new.facility_id or account.kind <> 'cash' or not account.active
     or new.counted_on < account.opening_date then
    raise exception 'That cash box is not in use on that day' using errcode = '23514', hint = 'account';
  end if;
  new.book_balance := account.opening_balance + coalesce((
    select sum(l.amount) from public.money_lines(new.facility_id) l
    where l.account_id = new.account_id and l.line_date <= new.counted_on
  ), 0);
  if new.counted <> new.book_balance and new.note is null then
    raise exception 'Say why the cash differs from the book' using errcode = '23514', hint = 'count_note';
  end if;
  return new;
end;
$$;

create trigger cash_count_rules before insert on public.cash_counts
  for each row execute function public.cash_count_rules();

alter table public.cash_counts enable row level security;
create policy "Accounts staff can read cash counts" on public.cash_counts
  for select to authenticated using ((select public.is_accounts_staff()));
create policy "Accounts staff can record cash counts" on public.cash_counts
  for insert to authenticated
  with check ((select public.is_accounts_staff()) and created_by = lower(coalesce(auth.jwt() ->> 'email', '')));

revoke all on public.cash_counts from anon, authenticated;
grant select on public.cash_counts to authenticated;
grant insert (facility_id, account_id, counted_on, counted, note) on public.cash_counts to authenticated;

create trigger cash_counts_log_change after insert on public.cash_counts
  for each row execute function public.log_change('note');

-- Bank statement lines ----------------------------------------------------------

create table public.bank_statement_lines (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  account_id uuid not null references public.money_accounts (id),
  line_date date not null,
  -- Banks show paise; money in is positive, money out negative.
  amount_paise bigint not null check (amount_paise <> 0 and abs(amount_paise) <= 10000000000),
  description text not null check (char_length(btrim(description)) between 1 and 300),
  reference text check (reference is null or char_length(btrim(reference)) between 1 and 60),
  balance_paise bigint,
  -- The recorded line it is paired with.
  matched_source text check (matched_source in ('entry', 'stay_payment', 'bill_payment', 'salary', 'advance')),
  matched_id uuid,
  matched_by text,
  matched_at timestamptz,
  -- Set aside: a line that needs no record (for example a payment that the
  -- bank sent back on the same day).
  set_aside_reason text check (set_aside_reason is null or char_length(btrim(set_aside_reason)) between 3 and 300),
  uploaded_by text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  uploaded_at timestamptz not null default now(),
  check ((matched_source is null) = (matched_id is null)),
  check (matched_id is null or set_aside_reason is null)
);

-- The same statement line uploaded twice is kept once.
create unique index bank_statement_lines_once on public.bank_statement_lines
  (account_id, line_date, amount_paise, description, coalesce(reference, ''), coalesce(balance_paise, -1));
-- A recorded line is paired with at most one statement line.
create unique index bank_statement_lines_matched on public.bank_statement_lines
  (account_id, matched_source, matched_id) where matched_id is not null;

-- Pairing by hand: the recorded line must be in the same account, with the
-- same amount to the rupee.
create function public.bank_statement_line_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.matched_id is not distinct from old.matched_id and new.matched_source is not distinct from old.matched_source then
    return new;
  end if;
  if new.matched_id is null then
    new.matched_by := null;
    new.matched_at := null;
    return new;
  end if;
  if not exists (
    select 1 from public.money_lines(new.facility_id) l
    where l.account_id = new.account_id and l.source = new.matched_source and l.line_id = new.matched_id
      and abs(l.amount::bigint * 100 - new.amount_paise) < 100
  ) then
    raise exception 'That line is not in this account with this amount' using errcode = '23514', hint = 'match_amount';
  end if;
  new.matched_by := lower(coalesce(auth.jwt() ->> 'email', ''));
  new.matched_at := now();
  return new;
end;
$$;

create trigger bank_statement_line_rules before update on public.bank_statement_lines
  for each row execute function public.bank_statement_line_rules();

alter table public.bank_statement_lines enable row level security;
create policy "Accounts staff can read statement lines" on public.bank_statement_lines
  for select to authenticated using ((select public.is_accounts_staff()));
create policy "Accounts staff can pair statement lines" on public.bank_statement_lines
  for update to authenticated
  using ((select public.is_accounts_staff())) with check ((select public.is_accounts_staff()));

revoke all on public.bank_statement_lines from anon, authenticated;
grant select on public.bank_statement_lines to authenticated;
grant update (matched_source, matched_id, set_aside_reason) on public.bank_statement_lines to authenticated;

create trigger bank_statement_lines_log_change after update on public.bank_statement_lines
  for each row execute function public.log_change('description', 'reference', 'set_aside_reason');

-- Pairs every unpaired statement line of an account with a recorded line of
-- the same amount (to the rupee) within 4 days, nearest day first, each
-- recorded line used once. Returns how many were paired.
create function public.pair_statement_lines(p_account uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  account public.money_accounts;
  s record;
  found_line record;
  paired integer := 0;
  me text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if not public.is_accounts_staff() then
    raise exception 'Only accounts staff can pair statement lines' using errcode = '42501';
  end if;
  select * into account from public.money_accounts where id = p_account;
  if not found then
    return 0;
  end if;

  for s in
    select * from public.bank_statement_lines b
    where b.account_id = p_account and b.matched_id is null and b.set_aside_reason is null
    order by b.line_date, b.id
  loop
    select l.source, l.line_id into found_line
    from public.money_lines(account.facility_id) l
    where l.account_id = p_account
      and abs(l.amount::bigint * 100 - s.amount_paise) < 100
      and abs(l.line_date - s.line_date) <= 4
      and not exists (
        select 1 from public.bank_statement_lines m
        where m.account_id = p_account and m.matched_source = l.source and m.matched_id = l.line_id
      )
    order by abs(l.line_date - s.line_date), l.recorded_at
    limit 1;
    if found then
      update public.bank_statement_lines
      set matched_source = found_line.source, matched_id = found_line.line_id
      where id = s.id;
      paired := paired + 1;
    end if;
  end loop;
  return paired;
end;
$$;

revoke execute on function public.pair_statement_lines(uuid) from public, anon;
grant execute on function public.pair_statement_lines(uuid) to authenticated;

-- Adds a statement's lines to a bank account (lines already added are
-- skipped), then pairs them. p_lines is a list of
-- {date, amount_paise, description, reference, balance_paise}.
create function public.add_statement_lines(p_account uuid, p_lines jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  account public.money_accounts;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  added integer;
  total integer := jsonb_array_length(p_lines);
begin
  if not public.is_accounts_staff() then
    raise exception 'Only accounts staff can add statement lines' using errcode = '42501';
  end if;
  select * into account from public.money_accounts where id = p_account;
  if not found or account.kind <> 'bank' then
    raise exception 'That is not a bank account' using errcode = '23514', hint = 'account';
  end if;
  if total > 2000 then
    raise exception 'Too many lines at once' using errcode = '23514', hint = 'statement_too_long';
  end if;
  if exists (select 1 from jsonb_array_elements(p_lines) x where (x ->> 'date')::date > today) then
    raise exception 'The day cannot be in the future' using errcode = '23514', hint = 'future';
  end if;

  with inserted as (
    insert into public.bank_statement_lines
      (facility_id, account_id, line_date, amount_paise, description, reference, balance_paise)
    select account.facility_id, p_account, (x ->> 'date')::date, (x ->> 'amount_paise')::bigint,
           btrim(x ->> 'description'), nullif(btrim(coalesce(x ->> 'reference', '')), ''),
           (x ->> 'balance_paise')::bigint
    from jsonb_array_elements(p_lines) x
    on conflict do nothing
    returning 1
  )
  select count(*) into added from inserted;

  return jsonb_build_object('added', added, 'skipped', total - added, 'paired', public.pair_statement_lines(p_account));
end;
$$;

revoke execute on function public.add_statement_lines(uuid, jsonb) from public, anon;
grant execute on function public.add_statement_lines(uuid, jsonb) to authenticated;

-- Hand-over to the accountant ---------------------------------------------------

-- Every line of every account between two days, with its details.
-- Accounts staff only.
create function public.handover_lines(p_facility text, p_from date, p_to date)
returns table (
  line_date date,
  account text,
  source text,
  amount integer,
  category text,
  party text,
  description text,
  method text,
  reference text,
  bill_number text,
  gst_amount integer,
  vendor_gstin text,
  photo_path text,
  recorded_by text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_accounts_staff() then
    raise exception 'Only accounts staff can read the hand-over' using errcode = '42501';
  end if;
  return query
    select l.line_date, a.name, l.source, l.amount, l.category, l.party, l.description,
           coalesce(e.method, p.method, bp.method, sa.method, ad.method),
           coalesce(e.reference, p.reference, bp.reference, sa.reference),
           b.bill_number, b.gst_amount, b.vendor_gstin, b.photo_path,
           coalesce(e.created_by, p.created_by, bp.created_by, sa.created_by, ad.created_by)
    from public.money_lines(p_facility) l
    join public.money_accounts a on a.id = l.account_id
    left join public.money_entries e on l.source = 'entry' and e.id = l.line_id
    left join public.payments p on l.source = 'stay_payment' and p.id = l.line_id
    left join public.bill_payments bp on l.source = 'bill_payment' and bp.id = l.line_id
    left join public.bills b on b.id = bp.bill_id
    left join public.salaries sa on l.source = 'salary' and sa.id = l.line_id
    left join public.staff_advances ad on l.source = 'advance' and ad.id = l.line_id
    where l.line_date between p_from and p_to
    order by l.line_date, l.recorded_at, a.name;
end;
$$;

revoke execute on function public.handover_lines(text, date, date) from public, anon;
grant execute on function public.handover_lines(text, date, date) to authenticated;
