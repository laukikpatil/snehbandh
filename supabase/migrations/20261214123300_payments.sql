-- Payments and receipts (phase 2, step 5).
--
-- Staff record a payment (UPI, bank transfer or cash) against a booking and
-- the database gives it the next receipt number for the financial year
-- (April to March), e.g. SB/2026-27/0001. Numbers never repeat or skip,
-- even when two staff save at the same moment.
--
-- An issued receipt is never edited. A mistake is fixed by a super admin
-- cancelling it, with a reason, and staff issuing a new one. Nothing is
-- ever deleted.
--
-- The payer's name, the payment reference and the cancel reason are
-- personal or free text (DPDP Act): only staff can read them, and the
-- change log never copies them.

create table public.receipt_counters (
  financial_year text primary key check (financial_year ~ '^\d{4}-\d{2}$'),
  last_number integer not null check (last_number > 0)
);

alter table public.receipt_counters enable row level security;
revoke all on public.receipt_counters from anon, authenticated;

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  booking_id uuid not null references public.bookings (id),
  amount integer not null check (amount between 1 and 1000000),
  method text not null check (method in ('upi', 'bank', 'cash')),
  reference text check (reference is null or char_length(reference) between 1 and 60),
  paid_on date not null,
  payer_name text not null check (char_length(btrim(payer_name)) between 2 and 100),
  covers text check (covers is null or char_length(covers) between 1 and 100),
  issued_on date not null default (now() at time zone 'Asia/Kolkata')::date,
  financial_year text not null default '',
  receipt_number text not null default '' ,
  status text not null default 'issued' check (status in ('issued', 'cancelled')),
  cancel_reason text check (cancel_reason is null or char_length(btrim(cancel_reason)) between 3 and 300),
  created_by text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  created_at timestamptz not null default now(),
  check (paid_on <= issued_on),
  check ((status = 'cancelled') = (cancel_reason is not null))
);

create unique index payments_receipt_number_idx on public.payments (receipt_number);
create index payments_booking_idx on public.payments (booking_id);
create index payments_facility_issued_idx on public.payments (facility_id, issued_on);

-- The financial year a date falls in, e.g. 2027-01-05 -> '2026-27'.
create function public.financial_year(p_day date)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when extract(month from p_day) >= 4
      then extract(year from p_day)::int || '-' || lpad(((extract(year from p_day)::int + 1) % 100)::text, 2, '0')
    else (extract(year from p_day)::int - 1) || '-' || lpad((extract(year from p_day)::int % 100)::text, 2, '0')
  end
$$;

-- Gives each new payment the next receipt number. Runs with the owner's
-- rights so staff never touch the counter themselves; the counter row is
-- locked while it is updated, so two payments never share a number.
create function public.issue_receipt_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_number integer;
begin
  if not exists (
    select 1 from public.bookings b
    where b.id = new.booking_id and b.facility_id = new.facility_id
  ) then
    raise exception 'Booking not found' using errcode = '23503';
  end if;
  new.status := 'issued';
  new.cancel_reason := null;
  new.issued_on := (now() at time zone 'Asia/Kolkata')::date;
  new.financial_year := public.financial_year(new.issued_on);
  insert into public.receipt_counters as c (financial_year, last_number)
  values (new.financial_year, 1)
  on conflict (financial_year) do update set last_number = c.last_number + 1
  returning last_number into next_number;
  new.receipt_number := 'SB/' || new.financial_year || '/' || lpad(next_number::text, 4, '0');
  return new;
end;
$$;

create trigger payments_issue_receipt_number
  before insert on public.payments
  for each row execute function public.issue_receipt_number();

-- An issued receipt can only be cancelled, once, with a reason. Nothing
-- else about it ever changes.
create function public.receipt_never_edited()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'issued' or new.status <> 'cancelled'
     or (to_jsonb(new) - 'status' - 'cancel_reason') <> (to_jsonb(old) - 'status' - 'cancel_reason') then
    raise exception 'An issued receipt cannot be changed, only cancelled' using errcode = '23514', hint = 'receipt_locked';
  end if;
  return new;
end;
$$;

create trigger payments_never_edited
  before update on public.payments
  for each row execute function public.receipt_never_edited();

alter table public.payments enable row level security;

create policy "Staff can see payments"
  on public.payments for select to authenticated
  using ((select public.is_staff()));

create policy "Staff can record payments in their own name"
  on public.payments for insert to authenticated
  with check (
    (select public.is_staff())
    and created_by = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

create policy "Super admins can cancel receipts"
  on public.payments for update to authenticated
  using ((select public.is_super_admin()))
  with check ((select public.is_super_admin()));

revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;
grant insert (facility_id, booking_id, amount, method, reference, paid_on, payer_name, covers)
  on public.payments to authenticated;
grant update (status, cancel_reason) on public.payments to authenticated;

create trigger payments_log_change
  after insert or update on public.payments
  for each row execute function public.log_change('payer_name', 'reference', 'cancel_reason', 'covers');

revoke execute on function public.issue_receipt_number() from public, anon, authenticated;
