-- Razorpay payment links for stays (phase 3, step 4).
--
-- Staff create a link for an amount on a booking and share it on WhatsApp.
-- When Razorpay's signed message says the link was paid, the website (with
-- its secret key) calls record_payment_link_paid, which issues exactly one
-- receipt however many times the message arrives. Card and bank details
-- stay with Razorpay; only its payment reference is kept here.

-- 1. Online payments on receipts -----------------------------------------

alter table public.payments drop constraint payments_method_check;
alter table public.payments
  add constraint payments_method_check check (method in ('upi', 'bank', 'cash', 'online'));

-- Staff cannot record an "online" payment by hand: only a paid link can.
drop policy "Staff can record payments in their own name" on public.payments;
create policy "Staff can record payments in their own name"
  on public.payments for insert to authenticated
  with check (
    (select public.is_staff())
    and created_by = lower(coalesce(auth.jwt() ->> 'email', ''))
    and method <> 'online'
  );

-- 2. Payment links -----------------------------------------------------------

create table public.payment_links (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  booking_id uuid not null references public.bookings (id),
  amount integer not null check (amount between 1 and 500000),
  covers text check (covers is null or char_length(btrim(covers)) between 1 and 100),
  -- creating: saved here, not yet at Razorpay. failed: Razorpay refused it.
  -- needs_attention: paid after the booking was cancelled; staff must act.
  status text not null default 'creating'
    check (status in ('creating', 'created', 'failed', 'paid', 'cancelled', 'expired', 'needs_attention')),
  razorpay_id text unique check (razorpay_id is null or razorpay_id ~ '^plink_[A-Za-z0-9]{6,40}$'),
  short_url text check (short_url is null or short_url ~ '^https://[^\s]{4,200}$'),
  payment_id uuid unique references public.payments (id),
  paid_reference text check (paid_reference is null or char_length(paid_reference) between 1 and 60),
  created_by text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'paid') = (payment_id is not null)),
  check (status not in ('created', 'paid', 'cancelled', 'expired', 'needs_attention')
         or (razorpay_id is not null and short_url is not null))
);

create index payment_links_booking_idx on public.payment_links (booking_id);

-- A link is only for a stay that is not cancelled; its facility follows the booking.
create function public.payment_link_check_booking()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  select b.status, b.facility_id into v_status, new.facility_id
  from public.bookings b where b.id = new.booking_id;
  if v_status is null then
    raise exception 'Booking not found' using errcode = '23503';
  end if;
  if v_status = 'cancelled' then
    raise exception 'No payment link for a cancelled booking'
      using errcode = '23514', hint = 'booking_cancelled';
  end if;
  new.status := 'creating';
  new.razorpay_id := null;
  new.short_url := null;
  new.payment_id := null;
  new.paid_reference := null;
  return new;
end;
$$;

create trigger payment_links_check_booking
  before insert on public.payment_links
  for each row execute function public.payment_link_check_booking();

-- Which status changes are allowed. Staff (through the website) move a link
-- from creating to created or failed, and cancel a created one. Only
-- Razorpay's confirmed messages (the functions below) mark it paid, expired
-- or needing attention. Amount, booking and who made it never change.
create function public.payment_link_status_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  from_razorpay boolean := coalesce(current_setting('snehabandh.razorpay_message', true), '') = 'on';
begin
  if (to_jsonb(new) - 'status' - 'razorpay_id' - 'short_url' - 'payment_id' - 'paid_reference' - 'updated_at')
     <> (to_jsonb(old) - 'status' - 'razorpay_id' - 'short_url' - 'payment_id' - 'paid_reference' - 'updated_at') then
    raise exception 'A payment link''s amount and booking cannot change' using errcode = '23514', hint = 'link_locked';
  end if;
  if old.razorpay_id is not null and new.razorpay_id is distinct from old.razorpay_id
     or old.short_url is not null and new.short_url is distinct from old.short_url then
    raise exception 'A payment link''s address cannot change' using errcode = '23514', hint = 'link_locked';
  end if;
  if not (
    (old.status = 'creating' and new.status in ('created', 'failed'))
    or (old.status = 'created' and new.status = 'cancelled')
    or (from_razorpay and old.status = 'created' and new.status in ('paid', 'expired', 'needs_attention'))
    or (from_razorpay and old.status = 'cancelled' and new.status = 'needs_attention')
  ) then
    raise exception 'This payment link can no longer be changed' using errcode = '23514', hint = 'link_locked';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger payment_links_status_rules
  before update on public.payment_links
  for each row execute function public.payment_link_status_rules();

alter table public.payment_links enable row level security;

create policy "Staff can see payment links"
  on public.payment_links for select to authenticated
  using ((select public.is_staff()));

create policy "Staff can create payment links in their own name"
  on public.payment_links for insert to authenticated
  with check (
    (select public.is_staff())
    and created_by = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

create policy "Staff can update payment links"
  on public.payment_links for update to authenticated
  using ((select public.is_staff()))
  with check ((select public.is_staff()));

revoke all on public.payment_links from anon, authenticated;
grant select on public.payment_links to authenticated;
grant insert (booking_id, amount, covers) on public.payment_links to authenticated;
grant update (status, razorpay_id, short_url) on public.payment_links to authenticated;

create trigger payment_links_log_change
  after insert or update on public.payment_links
  for each row execute function public.log_change('covers', 'short_url', 'paid_reference');

-- 3. Razorpay's confirmed messages ----------------------------------------------
-- Called by the website's server with its secret key, only after it has
-- checked Razorpay's signature. Never callable by staff or the public.

create function public.record_payment_link_paid(
  p_link_id uuid,
  p_razorpay_id text,
  p_payment_reference text,
  p_amount_paise integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.payment_links;
  v_booking public.bookings;
  v_payment_id uuid;
begin
  select * into v_link from public.payment_links where id = p_link_id for update;
  if v_link.id is null or v_link.razorpay_id is distinct from p_razorpay_id then
    raise exception 'Unknown payment link' using errcode = '23503', hint = 'unknown_link';
  end if;
  -- The same message again: the receipt already exists.
  if v_link.status in ('paid', 'needs_attention') then
    return 'already_recorded';
  end if;
  if p_amount_paise <> v_link.amount * 100 then
    raise exception 'Paid amount does not match the link' using errcode = '23514', hint = 'amount_mismatch';
  end if;
  if v_link.status not in ('created', 'cancelled', 'expired') then
    raise exception 'Payment link is not open' using errcode = '23514', hint = 'link_not_open';
  end if;

  perform set_config('snehabandh.razorpay_message', 'on', true);
  perform set_config('request.jwt.claims', '{"email":"razorpay"}', true);
  select * into v_booking from public.bookings where id = v_link.booking_id;

  -- Money arrived for a cancelled booking (or a link staff had cancelled):
  -- no receipt is issued automatically; staff see it and decide.
  if v_booking.status = 'cancelled' or v_link.status <> 'created' then
    if v_link.status = 'expired' then
      raise exception 'Payment for an expired link' using errcode = '23514', hint = 'link_not_open';
    end if;
    update public.payment_links
      set status = 'needs_attention', paid_reference = p_payment_reference
      where id = v_link.id;
    return 'needs_attention';
  end if;

  insert into public.payments
    (facility_id, booking_id, amount, method, reference, paid_on, payer_name, covers, created_by)
  values
    (v_link.facility_id, v_link.booking_id, v_link.amount, 'online', p_payment_reference,
     public.today_in_india(), v_booking.guest_name, v_link.covers, 'razorpay')
  returning id into v_payment_id;

  update public.payment_links
    set status = 'paid', payment_id = v_payment_id, paid_reference = p_payment_reference
    where id = v_link.id;
  return 'recorded';
end;
$$;

create function public.record_payment_link_closed(p_link_id uuid, p_razorpay_id text, p_status text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_status not in ('expired', 'cancelled') then
    raise exception 'Unknown status' using errcode = '22023';
  end if;
  perform set_config('snehabandh.razorpay_message', 'on', true);
  perform set_config('request.jwt.claims', '{"email":"razorpay"}', true);
  update public.payment_links
    set status = p_status
    where id = p_link_id and razorpay_id = p_razorpay_id and status = 'created';
  return case when found then 'recorded' else 'unchanged' end;
end;
$$;

revoke execute on function public.record_payment_link_paid(uuid, text, text, integer) from public, anon, authenticated;
revoke execute on function public.record_payment_link_closed(uuid, text, text) from public, anon, authenticated;
grant execute on function public.record_payment_link_paid(uuid, text, text, integer) to service_role;
grant execute on function public.record_payment_link_closed(uuid, text, text) to service_role;
revoke execute on function public.payment_link_check_booking() from public, anon, authenticated;
