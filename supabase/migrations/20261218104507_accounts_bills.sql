-- Accounts, step 2: bills and expenses (docs/ACCOUNTS-PRD.md).
--
-- - Bills: what Snehabandh owes a supplier (groceries, medicines, repairs),
--   with an optional photo. An everyday expense is a bill paid at once.
-- - Bill payments: money paid against a bill, in full or in parts, from a
--   cash box or bank account. A payment above the approval limit waits for a
--   super admin, who cannot approve a payment they recorded themselves.
-- - The accounts inbox: any staff member sends a bill photo with a note; an
--   accounts person records it as a bill or marks it not needed.
-- - The private "bills" bucket for bill photos: any staff member can add a
--   photo, only accounts staff can open one, nobody can delete one.
-- - Paid bill payments appear in the cash book as money out.
--
-- Nothing is deleted: a wrong bill or payment is cancelled with a reason.
-- Amounts are whole rupees. Days are India time.

-- Bills ----------------------------------------------------------------------

create table public.bills (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  vendor text not null check (char_length(btrim(vendor)) between 2 and 100),
  bill_number text check (bill_number is null or char_length(btrim(bill_number)) between 1 and 40),
  bill_date date not null,
  due_date date,
  category_id uuid not null references public.money_categories (id),
  description text not null check (char_length(btrim(description)) between 2 and 300),
  amount integer not null check (amount between 1 and 100000000),
  gst_amount integer check (gst_amount is null or gst_amount between 0 and amount),
  vendor_gstin text check (vendor_gstin is null or vendor_gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  photo_path text unique check (photo_path is null or photo_path ~ '^[0-9a-f-]{36}\.jpg$'),
  submission_id uuid unique,
  status text not null default 'open' check (status in ('open', 'cancelled')),
  cancel_reason text check (cancel_reason is null or char_length(btrim(cancel_reason)) between 3 and 300),
  created_by text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  created_at timestamptz not null default now(),
  check ((status = 'cancelled') = (cancel_reason is not null)),
  check (due_date is null or due_date >= bill_date)
);

create index bills_facility_date on public.bills (facility_id, bill_date);

-- Bill photos sent by staff, waiting for an accounts person.
create table public.bill_submissions (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  photo_path text not null unique check (photo_path ~ '^[0-9a-f-]{36}\.jpg$'),
  note text not null check (char_length(btrim(note)) between 2 and 300),
  amount integer check (amount is null or amount between 1 and 100000000),
  status text not null default 'new' check (status in ('new', 'recorded', 'not_needed')),
  bill_id uuid references public.bills (id),
  close_reason text check (close_reason is null or char_length(btrim(close_reason)) between 3 and 300),
  submitted_by text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  created_at timestamptz not null default now(),
  check ((status = 'recorded') = (bill_id is not null)),
  check ((status = 'not_needed') = (close_reason is not null))
);

alter table public.bills
  add constraint bills_submission_fk foreign key (submission_id) references public.bill_submissions (id);

-- A new bill: not in the future, an active "money out" category of the same
-- home, and, when recorded from the inbox, that sent photo (once only).
-- A bill can only be cancelled, and not while it has payments.
create function public.bill_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  sent public.bill_submissions;
begin
  if tg_op = 'UPDATE' then
    if old.status <> 'open' then
      raise exception 'A cancelled bill cannot be changed' using errcode = '23514', hint = 'bill_locked';
    end if;
    if exists (
      select 1 from public.bill_payments p
      where p.bill_id = old.id and p.status in ('paid', 'waiting_approval')
    ) then
      raise exception 'Cancel the payments first' using errcode = '23514', hint = 'bill_has_payments';
    end if;
    return new;
  end if;

  if new.bill_date > today then
    raise exception 'The day cannot be in the future' using errcode = '23514', hint = 'future';
  end if;
  if not exists (
    select 1 from public.money_categories c
    where c.id = new.category_id and c.facility_id = new.facility_id and c.active and c.direction = 'out'
  ) then
    raise exception 'That category cannot be used here' using errcode = '23514', hint = 'category';
  end if;
  if new.submission_id is not null then
    select * into sent from public.bill_submissions s where s.id = new.submission_id for update;
    if not found or sent.facility_id <> new.facility_id or sent.status <> 'new' then
      raise exception 'That sent bill was already dealt with' using errcode = '23514', hint = 'submission_closed';
    end if;
    new.photo_path := sent.photo_path;
  end if;
  return new;
end;
$$;

create trigger bill_rules
  before insert or update on public.bills
  for each row execute function public.bill_rules();

-- Recording a bill from the inbox closes the sent photo.
create function public.bill_closes_submission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.bill_submissions set status = 'recorded', bill_id = new.id where id = new.submission_id;
  return null;
end;
$$;

create trigger bill_closes_submission
  after insert on public.bills
  for each row when (new.submission_id is not null)
  execute function public.bill_closes_submission();

alter table public.bills enable row level security;
create policy "Accounts staff can read bills" on public.bills
  for select to authenticated using ((select public.is_accounts_staff()));
create policy "Accounts staff can record bills" on public.bills
  for insert to authenticated
  with check ((select public.is_accounts_staff()) and created_by = lower(coalesce(auth.jwt() ->> 'email', '')));
create policy "Accounts staff can cancel bills" on public.bills
  for update to authenticated
  using ((select public.is_accounts_staff())) with check ((select public.is_accounts_staff()));

revoke all on public.bills from anon, authenticated;
grant select on public.bills to authenticated;
grant insert (facility_id, vendor, bill_number, bill_date, due_date, category_id, description, amount,
              gst_amount, vendor_gstin, photo_path, submission_id)
  on public.bills to authenticated;
grant update (status, cancel_reason) on public.bills to authenticated;

create trigger bills_log_change after insert or update on public.bills
  for each row execute function public.log_change('vendor', 'bill_number', 'description', 'vendor_gstin',
                                                  'photo_path', 'cancel_reason');

-- The accounts inbox -----------------------------------------------------------

-- Only a new sent photo can be closed, once.
create function public.bill_submission_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status <> 'new' then
    raise exception 'That sent bill was already dealt with' using errcode = '23514', hint = 'submission_closed';
  end if;
  return new;
end;
$$;

create trigger bill_submission_rules
  before update on public.bill_submissions
  for each row execute function public.bill_submission_rules();

alter table public.bill_submissions enable row level security;
create policy "Staff see what they sent; accounts staff see all" on public.bill_submissions
  for select to authenticated
  using (
    (select public.is_accounts_staff())
    or ((select public.is_staff()) and submitted_by = lower(coalesce(auth.jwt() ->> 'email', '')))
  );
create policy "Staff can send bills" on public.bill_submissions
  for insert to authenticated
  with check ((select public.is_staff()) and submitted_by = lower(coalesce(auth.jwt() ->> 'email', '')));
create policy "Accounts staff can close sent bills" on public.bill_submissions
  for update to authenticated
  using ((select public.is_accounts_staff())) with check ((select public.is_accounts_staff()));

revoke all on public.bill_submissions from anon, authenticated;
grant select on public.bill_submissions to authenticated;
grant insert (facility_id, photo_path, note, amount) on public.bill_submissions to authenticated;
grant update (status, close_reason) on public.bill_submissions to authenticated;

create trigger bill_submissions_log_change after insert or update on public.bill_submissions
  for each row execute function public.log_change('note', 'photo_path', 'close_reason');

-- Paying bills -------------------------------------------------------------------

create table public.bill_payments (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  bill_id uuid not null references public.bills (id),
  paid_on date not null,
  account_id uuid not null references public.money_accounts (id),
  amount integer not null check (amount between 1 and 100000000),
  method text not null check (method in ('cash', 'upi', 'bank', 'cheque', 'card')),
  reference text check (reference is null or char_length(btrim(reference)) between 1 and 60),
  status text not null default 'paid' check (status in ('waiting_approval', 'paid', 'rejected', 'cancelled')),
  reason text check (reason is null or char_length(btrim(reason)) between 3 and 300),
  decided_by text,
  decided_at timestamptz,
  created_by text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  created_at timestamptz not null default now(),
  check ((status in ('rejected', 'cancelled')) = (reason is not null))
);

create index bill_payments_bill on public.bill_payments (bill_id);
create index bill_payments_account on public.bill_payments (account_id);

-- A new payment: for an open bill of the same home, not in the future, from
-- an account in use that day, and never more than is left to pay. Above the
-- approval limit it waits for a super admin.
--
-- Afterwards: a waiting payment is approved (paid) or rejected by a super
-- admin who did not record it; a paid one can be cancelled with a reason.
-- Nothing else changes.
create function public.bill_payment_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  me text := lower(coalesce(auth.jwt() ->> 'email', ''));
  bill public.bills;
  limit_amount integer;
  already bigint;
begin
  if tg_op = 'UPDATE' then
    if old.status = 'waiting_approval' and new.status in ('paid', 'rejected') then
      if not public.is_super_admin() then
        raise exception 'Only a super admin can approve a payment' using errcode = '42501';
      end if;
      if old.created_by = me then
        raise exception 'Someone else must approve a payment you recorded' using errcode = '23514', hint = 'own_payment';
      end if;
    elsif not (old.status = 'paid' and new.status = 'cancelled') then
      raise exception 'This payment cannot be changed' using errcode = '23514', hint = 'payment_locked';
    end if;
    new.decided_by := me;
    new.decided_at := now();
    return new;
  end if;

  select * into bill from public.bills b where b.id = new.bill_id for update;
  if not found or bill.facility_id <> new.facility_id or bill.status <> 'open' then
    raise exception 'That bill was cancelled' using errcode = '23514', hint = 'bill_cancelled';
  end if;
  if new.paid_on > today then
    raise exception 'The day cannot be in the future' using errcode = '23514', hint = 'future';
  end if;
  if not exists (
    select 1 from public.money_accounts a
    where a.id = new.account_id and a.facility_id = new.facility_id and a.active and new.paid_on >= a.opening_date
  ) then
    raise exception 'That account is not in use on that day' using errcode = '23514', hint = 'account';
  end if;
  select coalesce(sum(p.amount), 0) into already
  from public.bill_payments p
  where p.bill_id = new.bill_id and p.status in ('paid', 'waiting_approval');
  if already + new.amount > bill.amount then
    raise exception 'That is more than is left to pay' using errcode = '23514', hint = 'overpaid';
  end if;

  select s.approval_limit into limit_amount from public.accounts_settings s where s.facility_id = new.facility_id;
  new.status := case when new.amount > coalesce(limit_amount, 0) then 'waiting_approval' else 'paid' end;
  new.reason := null;
  new.decided_by := null;
  new.decided_at := null;
  return new;
end;
$$;

create trigger bill_payment_rules
  before insert or update on public.bill_payments
  for each row execute function public.bill_payment_rules();

alter table public.bill_payments enable row level security;
create policy "Accounts staff can read bill payments" on public.bill_payments
  for select to authenticated using ((select public.is_accounts_staff()));
create policy "Accounts staff can record bill payments" on public.bill_payments
  for insert to authenticated
  with check ((select public.is_accounts_staff()) and created_by = lower(coalesce(auth.jwt() ->> 'email', '')));
create policy "Accounts staff can decide on bill payments" on public.bill_payments
  for update to authenticated
  using ((select public.is_accounts_staff())) with check ((select public.is_accounts_staff()));

revoke all on public.bill_payments from anon, authenticated;
grant select on public.bill_payments to authenticated;
grant insert (facility_id, bill_id, paid_on, account_id, amount, method, reference)
  on public.bill_payments to authenticated;
grant update (status, reason) on public.bill_payments to authenticated;

create trigger bill_payments_log_change after insert or update on public.bill_payments
  for each row execute function public.log_change('reference', 'reason');

-- A bill and, for an expense paid at once, its payment, together: both are
-- saved or neither. Runs as the signed-in person, so every rule above applies.
-- Returns the bill's id and the payment's status (null when not paid yet).
create function public.record_bill(
  p_facility text,
  p_vendor text,
  p_bill_number text,
  p_bill_date date,
  p_due_date date,
  p_category uuid,
  p_description text,
  p_amount integer,
  p_gst_amount integer,
  p_vendor_gstin text,
  p_photo_path text,
  p_submission uuid,
  p_paid_on date,
  p_account uuid,
  p_method text,
  p_reference text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  bill_id uuid;
  payment_status text;
begin
  insert into public.bills (facility_id, vendor, bill_number, bill_date, due_date, category_id, description,
                            amount, gst_amount, vendor_gstin, photo_path, submission_id)
  values (p_facility, p_vendor, p_bill_number, p_bill_date, p_due_date, p_category, p_description,
          p_amount, p_gst_amount, p_vendor_gstin, p_photo_path, p_submission)
  returning id into bill_id;

  if p_paid_on is not null then
    insert into public.bill_payments (facility_id, bill_id, paid_on, account_id, amount, method, reference)
    values (p_facility, bill_id, p_paid_on, p_account, p_amount, p_method, p_reference)
    returning status into payment_status;
  end if;

  return jsonb_build_object('bill_id', bill_id, 'payment_status', payment_status);
end;
$$;

revoke execute on function public.record_bill(text, text, text, date, date, uuid, text, integer, integer, text,
                                              text, uuid, date, uuid, text, text) from public, anon;
grant execute on function public.record_bill(text, text, text, date, date, uuid, text, integer, integer, text,
                                             text, uuid, date, uuid, text, text) to authenticated;

-- Bill photos ----------------------------------------------------------------------

-- Private: no public address. Photos are made smaller (JPEG) in the browser
-- first, so 3 MB is plenty.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bills', 'bills', false, 3145728, array['image/jpeg']);

create policy "Staff can add bill photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'bills' and (select public.is_staff()));
create policy "Accounts staff can open bill photos" on storage.objects for select to authenticated
  using (bucket_id = 'bills' and (select public.is_accounts_staff()));

-- The cash book now includes paid bills -------------------------------------------

create or replace function public.money_lines(p_facility text)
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
    union all
    select bp.account_id, bp.paid_on, -bp.amount, 'bill_payment', b.id, b.description, b.vendor, c.name,
           bp.created_at
    from public.bill_payments bp
    join public.bills b on b.id = bp.bill_id
    join public.money_categories c on c.id = b.category_id
    where bp.facility_id = p_facility and bp.status = 'paid'
  )
  select l.*
  from lines l
  join public.money_accounts a on a.id = l.account_id
  where l.line_date >= a.opening_date
$$;

revoke execute on function public.money_lines(text) from public, anon, authenticated;
