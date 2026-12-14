-- Bookings, check-in and check-out (phase 2, step 4).
--
-- A booking holds one bed from the arrival day up to the departure day: the
-- guest sleeps there every night from arrival until the night before
-- departure. A long stay may leave the departure day open.
--
-- The database itself refuses two bookings for the same bed on the same
-- night, even if two staff press the button at the same moment. Cancelled
-- and finished stays no longer hold the bed.
--
-- Stages: reserved -> checked_in -> checked_out, or reserved -> cancelled.
-- Checking out early frees the bed from that day.
--
-- Guest name and phone are personal data (DPDP Act): only staff can read
-- them, and the change log never copies them.

create extension if not exists btree_gist with schema extensions;

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  bed_id uuid not null references public.beds (id),
  enquiry_id uuid references public.enquiries (id),
  guest_name text not null check (char_length(btrim(guest_name)) between 2 and 100),
  guest_phone text not null check (char_length(guest_phone) between 10 and 40),
  stay_length text not null check (stay_length in ('short', 'long')),
  arrival date not null,
  departure date,
  status text not null default 'reserved'
    check (status in ('reserved', 'checked_in', 'checked_out', 'cancelled')),
  created_by text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  created_at timestamptz not null default now(),
  check (departure is null or departure > arrival),
  check (stay_length = 'long' or departure is not null),
  -- No two live bookings for the same bed on the same night.
  constraint bookings_no_double_booking exclude using gist (
    bed_id with =,
    daterange(arrival, departure, '[)') with &&
  ) where (status in ('reserved', 'checked_in'))
);

create index bookings_facility_arrival_idx on public.bookings (facility_id, arrival);

-- A new booking needs a bed that is in use, in a room that is in use and
-- not under maintenance, in the booking's own facility.
create function public.booking_bed_usable()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.beds b
    join public.rooms r on r.id = b.room_id
    where b.id = new.bed_id
      and b.active and r.active and r.status = 'available'
      and r.facility_id = new.facility_id
  ) then
    raise exception 'That bed cannot be booked' using errcode = '23514', hint = 'bed_unusable';
  end if;
  return new;
end;
$$;

create trigger bookings_bed_usable
  before insert or update of bed_id on public.bookings
  for each row execute function public.booking_bed_usable();

-- Staff move a booking forward one stage at a time, and never change who
-- it is for or when once the guest has arrived.
create function public.booking_stage_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status and not (
    (old.status = 'reserved' and new.status in ('checked_in', 'cancelled'))
    or (old.status = 'checked_in' and new.status = 'checked_out')
  ) then
    raise exception 'A booking cannot go from % to %', old.status, new.status
      using errcode = '23514', hint = 'stage';
  end if;
  if old.status <> 'reserved'
     and (new.bed_id, new.arrival, new.guest_name, new.guest_phone)
         is distinct from (old.bed_id, old.arrival, old.guest_name, old.guest_phone) then
    raise exception 'Only a reserved booking can be changed' using errcode = '23514', hint = 'stage';
  end if;
  return new;
end;
$$;

create trigger bookings_stage_rules
  before update on public.bookings
  for each row execute function public.booking_stage_rules();

alter table public.bookings enable row level security;

create policy "Staff can see bookings"
  on public.bookings for select to authenticated
  using ((select public.is_staff()));

create policy "Staff can add bookings in their own name"
  on public.bookings for insert to authenticated
  with check (
    (select public.is_staff())
    and created_by = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

create policy "Staff can change bookings"
  on public.bookings for update to authenticated
  using ((select public.is_staff()))
  with check ((select public.is_staff()));

revoke all on public.bookings from anon, authenticated;
grant select on public.bookings to authenticated;
grant insert (facility_id, bed_id, enquiry_id, guest_name, guest_phone, stay_length, arrival, departure)
  on public.bookings to authenticated;
grant update (status, departure) on public.bookings to authenticated;

create trigger bookings_log_change
  after insert or update on public.bookings
  for each row execute function public.log_change('guest_name', 'guest_phone');

-- Checks a guest out. If they leave before the booked departure day (or a
-- long stay had none), the departure becomes today, so the bed is free
-- again from tonight. `p_today` is the date in India.
create function public.check_out(p_booking_id uuid, p_today date)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.bookings
  set status = 'checked_out',
      departure = case
        when departure is null or departure > p_today then greatest(p_today, arrival + 1)
        else departure
      end
  where id = p_booking_id;
  if not found then
    raise exception 'Booking not found' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public.check_out(uuid, date) from public, anon;
grant execute on function public.check_out(uuid, date) to authenticated;

-- Beds free for every night from p_arrival up to p_departure (open-ended
-- when p_departure is null), with their room, for the booking form.
create function public.free_beds(p_facility text, p_arrival date, p_departure date)
returns table (bed_id uuid, bed_label text, room_id uuid, room_label text, room_type text)
language sql
stable
security invoker
set search_path = ''
as $$
  select b.id, b.label, r.id, r.label, t.name
  from public.beds b
  join public.rooms r on r.id = b.room_id
  join public.room_types t on t.id = r.room_type_id
  where r.facility_id = p_facility
    and b.active and r.active and r.status = 'available'
    and not exists (
      select 1 from public.bookings k
      where k.bed_id = b.id
        and k.status in ('reserved', 'checked_in')
        and daterange(k.arrival, k.departure, '[)') && daterange(p_arrival, p_departure, '[)')
    )
  order by r.label, b.label
$$;

revoke execute on function public.free_beds(text, date, date) from public, anon;
grant execute on function public.free_beds(text, date, date) to authenticated;
