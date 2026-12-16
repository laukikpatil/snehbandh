-- Fixes from a careful review of phase 3 (16 December 2026).

-- 1. Removed details stay removed ------------------------------------------
-- Once a resident's details are removed, nothing personal can be added back
-- to that record: not their phone or ID, contacts or health notes, and no
-- new stay can be linked to it. A returning resident gets a new record, with
-- new consent.

create function public.resident_details_kept(p_resident_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.residents where id = p_resident_id and details_removed_on is null)
$$;
revoke execute on function public.resident_details_kept(uuid) from public, anon;
grant execute on function public.resident_details_kept(uuid) to authenticated;

create function public.resident_not_removed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.details_removed_on is not null then
    raise exception 'This resident''s details were removed' using errcode = '23514', hint = 'details_removed';
  end if;
  return new;
end;
$$;
create trigger residents_not_removed
  before update on public.residents
  for each row execute function public.resident_not_removed();

create function public.resident_details_needed()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  -- Health notes use the resident's own id; the other tables a resident_id.
  v_resident uuid := (to_jsonb(new) ->> case when tg_table_name = 'health_notes' then 'id' else 'resident_id' end)::uuid;
begin
  if v_resident is not null and not public.resident_details_kept(v_resident) then
    raise exception 'This resident''s details were removed' using errcode = '23514', hint = 'details_removed';
  end if;
  return new;
end;
$$;
create trigger emergency_contacts_details_needed
  before insert or update on public.emergency_contacts
  for each row execute function public.resident_details_needed();
create trigger health_notes_details_needed
  before insert or update on public.health_notes
  for each row execute function public.resident_details_needed();
create trigger bookings_resident_details_needed
  before insert or update of resident_id on public.bookings
  for each row execute function public.resident_details_needed();

-- 2. Removal also removes the enquiry the stays came from --------------------

create or replace function public.remove_resident_details(p_resident_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Only super admins can remove a resident''s details' using errcode = '42501';
  end if;
  if p_reason is null or p_reason not in ('request', 'keeping_period') then
    raise exception 'Please give the reason' using errcode = '23514';
  end if;
  if not exists (select 1 from public.residents where id = p_resident_id and details_removed_on is null) then
    raise exception 'No such resident, or already removed' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.bookings
    where resident_id = p_resident_id and status in ('reserved', 'checked_in')
  ) then
    raise exception 'The resident has a stay booked or under way' using errcode = '23514', hint = 'live_stay';
  end if;
  if p_reason = 'keeping_period' and not public.resident_past_keeping(p_resident_id) then
    raise exception 'The keeping period has not ended' using errcode = '23514', hint = 'too_soon';
  end if;

  perform set_config('snehabandh.removing_details', 'on', true);
  delete from public.emergency_contacts where resident_id = p_resident_id;
  delete from public.health_notes where id = p_resident_id;
  update public.bookings set guest_phone = null where resident_id = p_resident_id and guest_phone is not null;
  -- The enquiries the stays came from, with their staff notes; the stays
  -- keep everything else.
  with gone as (
    delete from public.enquiries
    where id in (
      select enquiry_id from public.bookings
      where resident_id = p_resident_id and enquiry_id is not null
    )
    returning id
  )
  insert into public.change_log (changed_by, action, table_name, record_id, details)
  select lower(coalesce(auth.jwt() ->> 'email', 'system')), 'removed', 'enquiries', id::text,
         jsonb_build_object('reason', p_reason)
  from gone;
  update public.residents
     set phone = null, id_type = null, id_last4 = null,
         details_removed_on = public.today_in_india(), removal_reason = p_reason
   where id = p_resident_id;
  perform set_config('snehabandh.removing_details', 'off', true);
end;
$$;

-- 3. One resident per stay, linked only when the resident is added ----------

create or replace function public.add_resident(
  p_booking_id uuid,
  p_full_name text,
  p_phone text,
  p_id_type text,
  p_id_last4 text,
  p_consent_text text,
  p_consent_given_on date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings;
  v_resident uuid;
begin
  if not public.is_staff() then
    raise exception 'Only staff can add residents' using errcode = '42501';
  end if;
  -- Locked, so two staff saving at once cannot both add a resident.
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if v_booking.id is null then
    raise exception 'Booking not found' using errcode = '42501';
  end if;
  if v_booking.resident_id is not null then
    raise exception 'This stay already has a resident' using errcode = '23514', hint = 'already_linked';
  end if;
  insert into public.residents (facility_id, full_name, phone, id_type, id_last4, consent_text, consent_given_on)
  values (v_booking.facility_id, p_full_name, p_phone, p_id_type, p_id_last4, p_consent_text, p_consent_given_on)
  returning id into v_resident;
  update public.bookings set resident_id = v_resident where id = p_booking_id;
  return v_resident;
end;
$$;

revoke update (resident_id) on public.bookings from authenticated;

-- 4. Money on a link that was not open is flagged, never dropped -------------

create or replace function public.payment_link_status_rules()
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
    or (from_razorpay and old.status in ('creating', 'failed', 'cancelled', 'expired') and new.status = 'needs_attention')
  ) then
    raise exception 'This payment link can no longer be changed' using errcode = '23514', hint = 'link_locked';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- Only Razorpay's own short addresses can be shown to staff to send.
alter table public.payment_links
  add constraint payment_links_razorpay_address check (short_url is null or short_url ~ '^https://rzp\.io/');

drop function public.record_payment_link_paid(uuid, text, text, integer);

-- p_paid_on: the day the family paid (India time), from Razorpay's message.
create function public.record_payment_link_paid(
  p_link_id uuid,
  p_razorpay_id text,
  p_payment_reference text,
  p_amount_paise integer,
  p_paid_on date default null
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
  -- The same message again: already handled.
  if v_link.status in ('paid', 'needs_attention') then
    return 'already_recorded';
  end if;
  if p_amount_paise <> v_link.amount * 100 then
    raise exception 'Paid amount does not match the link' using errcode = '23514', hint = 'amount_mismatch';
  end if;

  perform set_config('snehabandh.razorpay_message', 'on', true);
  perform set_config('request.jwt.claims', '{"email":"razorpay"}', true);
  select * into v_booking from public.bookings where id = v_link.booking_id;

  -- Money arrived for a cancelled booking, or on a link that was cancelled,
  -- had expired or was never finished: no receipt is issued automatically;
  -- staff see it on Today and decide.
  if v_booking.status = 'cancelled' or v_link.status <> 'created' then
    update public.payment_links
      set status = 'needs_attention', paid_reference = p_payment_reference
      where id = v_link.id;
    return 'needs_attention';
  end if;

  insert into public.payments
    (facility_id, booking_id, amount, method, reference, paid_on, payer_name, covers, created_by)
  values
    (v_link.facility_id, v_link.booking_id, v_link.amount, 'online', p_payment_reference,
     least(coalesce(p_paid_on, public.today_in_india()), public.today_in_india()),
     v_booking.guest_name, v_link.covers, 'razorpay')
  returning id into v_payment_id;

  update public.payment_links
    set status = 'paid', payment_id = v_payment_id, paid_reference = p_payment_reference
    where id = v_link.id;
  return 'recorded';
end;
$$;

revoke execute on function public.record_payment_link_paid(uuid, text, text, integer, date) from public, anon, authenticated;
grant execute on function public.record_payment_link_paid(uuid, text, text, integer, date) to service_role;

-- 5. Smaller fixes -----------------------------------------------------------

-- The type of ID shown is not copied into the change log either.
drop trigger residents_log_change on public.residents;
create trigger residents_log_change
  after insert or update on public.residents
  for each row execute function public.log_change('full_name', 'phone', 'id_type', 'id_last4', 'consent_text');

-- A new booking always has a phone number (only removal may clear it later).
create function public.booking_phone_needed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.guest_phone is null then
    raise exception 'A booking needs a phone number' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger bookings_phone_needed
  before insert on public.bookings
  for each row execute function public.booking_phone_needed();
