-- Safeguards from the phase 2 review, as decided by the owner on
-- 14 December 2026.
--
-- 1. A bed or room that a current or future guest is booked into cannot be
--    taken out of use or put under maintenance. Staff move or end the
--    booking first, so no guest ever disappears from the calendar.
-- 2. A guest is checked in only on or after their arrival day (in India).
-- 3. Payments are only recorded for reserved, staying or finished stays,
--    never for a cancelled booking.
-- 4. A receipt keeps the stay it was issued for (room, bed, dates), so
--    printing it again later shows the same details.
-- 5. If a photo row cannot be saved, the website removes the file it has
--    just uploaded, so no photo is left in storage without a record.

-- Today's date in India, used by the rules below.
create function public.today_in_india()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

-- 1. Beds and rooms in use by a guest -----------------------------------

-- True when a guest is booked into the bed for today or any later night.
create function public.bed_has_guest(p_bed_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.bookings b
    where b.bed_id = p_bed_id
      and b.status in ('reserved', 'checked_in')
      and (b.departure is null or b.departure > public.today_in_india())
  )
$$;

revoke execute on function public.bed_has_guest(uuid) from public, anon;
grant execute on function public.bed_has_guest(uuid) to authenticated;

create function public.bed_keep_while_booked()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.active and not new.active and public.bed_has_guest(old.id) then
    raise exception 'Bed % has a guest booked', old.label
      using errcode = '23514', hint = 'bed_booked';
  end if;
  return new;
end;
$$;

create trigger beds_keep_while_booked
  before update of active on public.beds
  for each row execute function public.bed_keep_while_booked();

create function public.room_keep_while_booked()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if ((old.active and not new.active) or (old.status = 'available' and new.status = 'maintenance'))
     and exists (select 1 from public.beds b where b.room_id = old.id and public.bed_has_guest(b.id)) then
    raise exception 'Room % has a guest booked', old.label
      using errcode = '23514', hint = 'bed_booked';
  end if;
  return new;
end;
$$;

create trigger rooms_keep_while_booked
  before update of active, status on public.rooms
  for each row execute function public.room_keep_while_booked();

-- 2. Check in only from the arrival day ---------------------------------

create function public.booking_check_in_on_time()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status = 'reserved' and new.status = 'checked_in' and new.arrival > public.today_in_india() then
    raise exception 'A guest can be checked in from their arrival day'
      using errcode = '23514', hint = 'too_early';
  end if;
  return new;
end;
$$;

create trigger bookings_check_in_on_time
  before update of status on public.bookings
  for each row execute function public.booking_check_in_on_time();

-- 3 and 4. Payments: never for a cancelled stay; the receipt keeps the stay

alter table public.payments
  add column stay_room text,
  add column stay_bed text,
  add column stay_arrival date,
  add column stay_departure date;

create or replace function public.issue_receipt_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_number integer;
  v_status text;
begin
  select b.status, r.label, d.label, b.arrival, b.departure
    into v_status, new.stay_room, new.stay_bed, new.stay_arrival, new.stay_departure
  from public.bookings b
  join public.beds d on d.id = b.bed_id
  join public.rooms r on r.id = d.room_id
  where b.id = new.booking_id and b.facility_id = new.facility_id;
  if v_status is null then
    raise exception 'Booking not found' using errcode = '23503';
  end if;
  if v_status = 'cancelled' then
    raise exception 'No payment can be recorded for a cancelled booking'
      using errcode = '23514', hint = 'booking_cancelled';
  end if;
  new.status := 'issued';
  new.cancel_reason := null;
  new.issued_on := public.today_in_india();
  new.financial_year := public.financial_year(new.issued_on);
  insert into public.receipt_counters as c (financial_year, last_number)
  values (new.financial_year, 1)
  on conflict (financial_year) do update set last_number = c.last_number + 1
  returning last_number into next_number;
  new.receipt_number := 'SB/' || new.financial_year || '/' || lpad(next_number::text, 4, '0');
  return new;
end;
$$;

-- Receipts issued before this change get the stay as it is now. Their
-- "never edited" rule and change log are paused for this one-off fill.
alter table public.payments disable trigger user;
update public.payments p
set stay_room = r.label, stay_bed = d.label, stay_arrival = b.arrival, stay_departure = b.departure
from public.bookings b
join public.beds d on d.id = b.bed_id
join public.rooms r on r.id = d.room_id
where b.id = p.booking_id and p.stay_arrival is null;
alter table public.payments enable trigger user;

-- 5. Removing a just-uploaded photo that has no record -----------------

create policy "Staff can remove photos that nothing uses"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'photos'
    and (select public.is_staff())
    and not exists (select 1 from public.photos p where p.path = name)
  );

-- Removing a file means finding it first, so staff may also list the
-- website's photo files (they are public anyway).
create policy "Staff can see website photo files"
  on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (select public.is_staff()));
