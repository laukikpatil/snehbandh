-- Accounts, step 1: the cash book (docs/ACCOUNTS-PRD.md).
--
-- - An "accounts" mark on staff. Super admins and staff with the mark are
--   "accounts staff": they see and record money matters.
-- - Money accounts: the places money sits (the cash box, each bank account),
--   each with an opening balance on a starting day.
-- - Categories for money in and money out, which a super admin can change.
-- - Settings: the approval limit (used from step 2) and which accounts stay
--   payments go into (cash payments, and UPI / bank / online payments).
-- - Money entries: other income and transfers between accounts. Bills and
--   expenses come in step 2. Entries are never deleted: a wrong one is
--   cancelled with a reason.
-- - cash_book and account_balances: every line in an account (entries plus
--   stay payments) with a running balance, for accounts staff only.
--
-- Amounts are whole rupees, like stay payments. Days are India time.

-- Accounts staff ------------------------------------------------------------

alter table public.staff add column accounts boolean not null default false;
grant update (accounts) on public.staff to authenticated;

-- True for super admins and for active staff marked as accounts staff.
create function public.is_accounts_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.staff s
    where s.active
      and s.email = lower(coalesce(auth.jwt() ->> 'email', ''))
      and (s.role = 'super_admin' or s.accounts)
  )
$$;

revoke execute on function public.is_accounts_staff() from public, anon;
grant execute on function public.is_accounts_staff() to authenticated;

-- Money accounts --------------------------------------------------------------

create table public.money_accounts (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  name text not null check (char_length(btrim(name)) between 2 and 60),
  kind text not null check (kind in ('cash', 'bank')),
  -- Only the last 4 digits of a bank account number are kept.
  last_digits text check (last_digits is null or last_digits ~ '^\d{4}$'),
  opening_balance integer not null default 0 check (opening_balance between -100000000 and 100000000),
  opening_date date not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (facility_id, name),
  check (kind = 'bank' or last_digits is null)
);

alter table public.money_accounts enable row level security;
create policy "Accounts staff can read money accounts" on public.money_accounts
  for select to authenticated using ((select public.is_accounts_staff()));
create policy "Super admins can add money accounts" on public.money_accounts
  for insert to authenticated with check ((select public.is_super_admin()));
create policy "Super admins can change money accounts" on public.money_accounts
  for update to authenticated
  using ((select public.is_super_admin())) with check ((select public.is_super_admin()));

revoke all on public.money_accounts from anon, authenticated;
grant select on public.money_accounts to authenticated;
grant insert (facility_id, name, kind, last_digits, opening_balance, opening_date) on public.money_accounts to authenticated;
grant update (name, last_digits, opening_balance, opening_date, active) on public.money_accounts to authenticated;

create trigger money_accounts_log_change after insert or update on public.money_accounts
  for each row execute function public.log_change();

-- Categories -----------------------------------------------------------------

create table public.money_categories (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  name text not null check (char_length(btrim(name)) between 2 and 60),
  direction text not null check (direction in ('in', 'out')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (facility_id, direction, name)
);

alter table public.money_categories enable row level security;
create policy "Accounts staff can read categories" on public.money_categories
  for select to authenticated using ((select public.is_accounts_staff()));
create policy "Super admins can add categories" on public.money_categories
  for insert to authenticated with check ((select public.is_super_admin()));
create policy "Super admins can change categories" on public.money_categories
  for update to authenticated
  using ((select public.is_super_admin())) with check ((select public.is_super_admin()));

revoke all on public.money_categories from anon, authenticated;
grant select on public.money_categories to authenticated;
grant insert (facility_id, name, direction) on public.money_categories to authenticated;
grant update (name, active) on public.money_categories to authenticated;

create trigger money_categories_log_change after insert or update on public.money_categories
  for each row execute function public.log_change();

-- Settings -------------------------------------------------------------------

create table public.accounts_settings (
  facility_id text primary key references public.facilities (id),
  -- For the change log, which names each changed row by its id.
  id uuid not null unique default gen_random_uuid(),
  -- Payments above this need a super admin's approval (from step 2).
  approval_limit integer not null default 10000 check (approval_limit between 0 and 10000000),
  -- Where stay payments go: cash ones, and UPI, bank and online ones.
  stay_cash_account uuid references public.money_accounts (id),
  stay_bank_account uuid references public.money_accounts (id)
);

alter table public.accounts_settings enable row level security;
create policy "Accounts staff can read the settings" on public.accounts_settings
  for select to authenticated using ((select public.is_accounts_staff()));
create policy "Super admins can change the settings" on public.accounts_settings
  for update to authenticated
  using ((select public.is_super_admin())) with check ((select public.is_super_admin()));

revoke all on public.accounts_settings from anon, authenticated;
grant select on public.accounts_settings to authenticated;
grant update (approval_limit, stay_cash_account, stay_bank_account) on public.accounts_settings to authenticated;

-- The accounts named in the settings must belong to the same home.
create function public.accounts_settings_same_facility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.money_accounts a
    where a.id in (new.stay_cash_account, new.stay_bank_account)
      and a.facility_id <> new.facility_id
  ) then
    raise exception 'That account belongs to another home' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger accounts_settings_same_facility
  before insert or update on public.accounts_settings
  for each row execute function public.accounts_settings_same_facility();

create trigger accounts_settings_log_change after update on public.accounts_settings
  for each row execute function public.log_change();

-- Starting placeholders, which a super admin renames or replaces.
with cash as (
  insert into public.money_accounts (facility_id, name, kind, opening_date)
  values ('kagal', 'Cash box', 'cash', '2026-12-01')
  returning id
), bank as (
  insert into public.money_accounts (facility_id, name, kind, opening_date)
  values ('kagal', 'Bank account (to be named)', 'bank', '2026-12-01')
  returning id
)
insert into public.accounts_settings (facility_id, approval_limit, stay_cash_account, stay_bank_account)
select 'kagal', 10000, cash.id, bank.id from cash, bank;

insert into public.money_categories (facility_id, name, direction)
values
  ('kagal', 'Donations received', 'in'),
  ('kagal', 'Grants', 'in'),
  ('kagal', 'Bank interest', 'in'),
  ('kagal', 'Other income', 'in'),
  ('kagal', 'Food and groceries', 'out'),
  ('kagal', 'Medicines and medical', 'out'),
  ('kagal', 'Electricity and water', 'out'),
  ('kagal', 'Gas', 'out'),
  ('kagal', 'Staff salaries', 'out'),
  ('kagal', 'Repairs and maintenance', 'out'),
  ('kagal', 'Housekeeping', 'out'),
  ('kagal', 'Transport', 'out'),
  ('kagal', 'Events and activities', 'out'),
  ('kagal', 'Office and phone', 'out'),
  ('kagal', 'Bank charges', 'out'),
  ('kagal', 'Other expenses', 'out');

-- Money entries ---------------------------------------------------------------

create table public.money_entries (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  kind text not null check (kind in ('income', 'transfer')),
  entry_date date not null,
  account_id uuid not null references public.money_accounts (id),
  to_account_id uuid references public.money_accounts (id),
  category_id uuid references public.money_categories (id),
  amount integer not null check (amount between 1 and 100000000),
  -- Who paid, for income (may be a person's name).
  party text check (party is null or char_length(btrim(party)) between 2 and 100),
  description text not null check (char_length(btrim(description)) between 2 and 300),
  method text check (method is null or method in ('cash', 'upi', 'bank', 'cheque', 'card', 'online')),
  reference text check (reference is null or char_length(btrim(reference)) between 1 and 60),
  status text not null default 'recorded' check (status in ('recorded', 'cancelled')),
  cancel_reason text check (cancel_reason is null or char_length(btrim(cancel_reason)) between 3 and 300),
  created_by text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  created_at timestamptz not null default now(),
  check ((status = 'cancelled') = (cancel_reason is not null)),
  check ((kind = 'transfer') = (to_account_id is not null)),
  check ((kind = 'transfer') = (category_id is null)),
  check (to_account_id is null or to_account_id <> account_id)
);

create index money_entries_account_idx on public.money_entries (account_id, entry_date);
create index money_entries_to_account_idx on public.money_entries (to_account_id, entry_date);

-- A new entry: its accounts and category belong to the same home and are in
-- use, income uses a money-in category, and the day is not in the future nor
-- before the account's starting day.
create function public.money_entry_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if tg_op = 'UPDATE' then
    if old.status <> 'recorded' then
      raise exception 'A cancelled entry cannot be changed' using errcode = '23514', hint = 'entry_locked';
    end if;
    return new;
  end if;

  if new.entry_date > today then
    raise exception 'The day cannot be in the future' using errcode = '23514', hint = 'future';
  end if;
  if exists (
    select 1 from public.money_accounts a
    where a.id in (new.account_id, new.to_account_id)
      and (a.facility_id <> new.facility_id or not a.active or new.entry_date < a.opening_date)
  ) then
    raise exception 'That account is not in use on that day' using errcode = '23514', hint = 'account';
  end if;
  if new.category_id is not null and not exists (
    select 1 from public.money_categories c
    where c.id = new.category_id and c.facility_id = new.facility_id and c.active
      and c.direction = case new.kind when 'income' then 'in' else 'out' end
  ) then
    raise exception 'That category cannot be used here' using errcode = '23514', hint = 'category';
  end if;
  return new;
end;
$$;

create trigger money_entry_rules
  before insert or update on public.money_entries
  for each row execute function public.money_entry_rules();

alter table public.money_entries enable row level security;
create policy "Accounts staff can read entries" on public.money_entries
  for select to authenticated using ((select public.is_accounts_staff()));
create policy "Accounts staff can record entries" on public.money_entries
  for insert to authenticated
  with check ((select public.is_accounts_staff()) and created_by = lower(coalesce(auth.jwt() ->> 'email', '')));
create policy "Accounts staff can cancel entries" on public.money_entries
  for update to authenticated
  using ((select public.is_accounts_staff())) with check ((select public.is_accounts_staff()));

revoke all on public.money_entries from anon, authenticated;
grant select on public.money_entries to authenticated;
grant insert (facility_id, kind, entry_date, account_id, to_account_id, category_id, amount, party,
              description, method, reference)
  on public.money_entries to authenticated;
grant update (status, cancel_reason) on public.money_entries to authenticated;

-- The change log records what changed, never who paid or what was written.
create trigger money_entries_log_change after insert or update on public.money_entries
  for each row execute function public.log_change('party', 'description', 'reference', 'cancel_reason');

-- Every line in every account -------------------------------------------------

-- One row per money movement in an account, from its starting day:
-- recorded entries (income in, transfers out and in) and issued stay
-- payments (into the account the settings name for their method).
-- Internal: only the reading functions below use it.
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
  recorded_at timestamptz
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
           c.name as category, e.created_at as recorded_at
    from public.money_entries e
    left join public.money_categories c on c.id = e.category_id
    where e.facility_id = p_facility and e.status = 'recorded'
    union all
    select e.to_account_id, e.entry_date, e.amount, 'entry', e.id, e.description, e.party, null, e.created_at
    from public.money_entries e
    where e.facility_id = p_facility and e.status = 'recorded' and e.kind = 'transfer'
    union all
    select case p.method when 'cash' then s.stay_cash_account else s.stay_bank_account end,
           p.paid_on, p.amount, 'stay_payment', p.id, p.receipt_number, p.payer_name, null, p.created_at
    from public.payments p
    join public.accounts_settings s on s.facility_id = p.facility_id
    where p.facility_id = p_facility and p.status = 'issued'
  )
  select l.*
  from lines l
  join public.money_accounts a on a.id = l.account_id
  where l.line_date >= a.opening_date
$$;

revoke execute on function public.money_lines(text) from public, anon, authenticated;

-- An account's lines between two days, with the balance before the first
-- and after each line. Accounts staff only.
create function public.cash_book(p_account uuid, p_from date, p_to date)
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
    select l.line_date, l.amount, l.source, l.source_id, l.description, l.party, l.category, l.recorded_at,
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

revoke execute on function public.cash_book(uuid, date, date) from public, anon;
grant execute on function public.cash_book(uuid, date, date) to authenticated;

-- Each account's balance at the end of a day. Accounts staff only.
create function public.account_balances(p_facility text, p_on date)
returns table (account_id uuid, balance bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_accounts_staff() then
    raise exception 'Only accounts staff can read balances' using errcode = '42501';
  end if;
  return query
    select a.id, a.opening_balance + coalesce((
      select sum(l.amount) from public.money_lines(p_facility) l
      where l.account_id = a.id and l.line_date <= p_on
    ), 0)::bigint
    from public.money_accounts a
    where a.facility_id = p_facility;
end;
$$;

revoke execute on function public.account_balances(text, date) from public, anon;
grant execute on function public.account_balances(text, date) to authenticated;
