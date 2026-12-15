-- Resident records (phase 3, step 1).
--
-- A resident is a person who stays (or stayed) at Snehabandh. Their record
-- holds what staff need to look after them: name, phone, the kind of ID
-- they showed (only its type and last 4 characters, never a copy), their
-- emergency contacts, and the consent they gave for Snehabandh to keep
-- these details. Health notes come in step 2 and only "care staff" and
-- super admins will see them; this step adds that mark on the staff list.
--
-- Every stay (booking) can be linked to its resident, which gives the stay
-- history.
--
-- Personal data (India's DPDP Act): only staff can read it, and the change
-- log records that a detail changed but never copies it. Nothing is ever
-- deleted here; step 3 adds removal on request.

-- Care staff ---------------------------------------------------------------

alter table public.staff add column care boolean not null default false;
grant update (care) on public.staff to authenticated;

-- True for super admins and for active staff marked as care staff.
create function public.is_care_staff()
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
      and (s.role = 'super_admin' or s.care)
  )
$$;

revoke execute on function public.is_care_staff() from public, anon;
grant execute on function public.is_care_staff() to authenticated;

-- Residents ----------------------------------------------------------------

create table public.residents (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  full_name text not null check (char_length(btrim(full_name)) between 2 and 100),
  phone text check (phone is null or char_length(phone) between 10 and 40),
  id_type text check (id_type in ('aadhaar', 'pan', 'passport', 'voter_id', 'driving_licence', 'other')),
  id_last4 text check (id_last4 ~ '^[A-Za-z0-9]{4}$'),
  -- Both or neither: the type of ID and its last 4 characters.
  check ((id_type is null) = (id_last4 is null)),
  -- The exact words the resident agreed to, when, and who recorded it.
  consent_text text not null check (char_length(consent_text) between 20 and 2000),
  consent_given_on date not null,
  consent_recorded_by text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  created_at timestamptz not null default now(),
  check (consent_given_on <= (now() at time zone 'Asia/Kolkata')::date)
);

create index residents_facility_name_idx on public.residents (facility_id, full_name);

create table public.emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  resident_id uuid not null references public.residents (id),
  name text not null check (char_length(btrim(name)) between 2 and 100),
  relationship text not null check (char_length(btrim(relationship)) between 2 and 60),
  phone text not null check (char_length(phone) between 10 and 40),
  sort_order integer not null default 0 check (sort_order between 0 and 1000),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index emergency_contacts_resident_idx on public.emergency_contacts (resident_id, sort_order);

-- Each stay can name its resident, in the same facility.
alter table public.bookings add column resident_id uuid references public.residents (id);
create index bookings_resident_idx on public.bookings (resident_id);

create function public.booking_resident_same_facility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.resident_id is not null and not exists (
    select 1 from public.residents r where r.id = new.resident_id and r.facility_id = new.facility_id
  ) then
    raise exception 'That resident belongs to another home' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger bookings_resident_same_facility
  before insert or update of resident_id on public.bookings
  for each row execute function public.booking_resident_same_facility();

-- Access -------------------------------------------------------------------

alter table public.residents enable row level security;
alter table public.emergency_contacts enable row level security;

create policy "Staff can see residents"
  on public.residents for select to authenticated
  using ((select public.is_staff()));
create policy "Staff can add residents, recording consent in their own name"
  on public.residents for insert to authenticated
  with check (
    (select public.is_staff())
    and consent_recorded_by = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
create policy "Staff can change residents"
  on public.residents for update to authenticated
  using ((select public.is_staff()))
  with check ((select public.is_staff()));

create policy "Staff can see emergency contacts"
  on public.emergency_contacts for select to authenticated
  using ((select public.is_staff()));
create policy "Staff can add emergency contacts"
  on public.emergency_contacts for insert to authenticated
  with check ((select public.is_staff()));
create policy "Staff can change emergency contacts"
  on public.emergency_contacts for update to authenticated
  using ((select public.is_staff()))
  with check ((select public.is_staff()));

revoke all on public.residents, public.emergency_contacts from anon, authenticated;
grant select on public.residents, public.emergency_contacts to authenticated;
grant insert (facility_id, full_name, phone, id_type, id_last4, consent_text, consent_given_on)
  on public.residents to authenticated;
-- Consent is never rewritten; a new consent comes with step 3.
grant update (full_name, phone, id_type, id_last4) on public.residents to authenticated;
grant insert (resident_id, name, relationship, phone, sort_order) on public.emergency_contacts to authenticated;
grant update (name, relationship, phone, sort_order, active) on public.emergency_contacts to authenticated;
grant update (resident_id) on public.bookings to authenticated;

create trigger residents_log_change
  after insert or update on public.residents
  for each row execute function public.log_change('full_name', 'phone', 'id_last4', 'consent_text');

create trigger emergency_contacts_log_change
  after insert or update on public.emergency_contacts
  for each row execute function public.log_change('name', 'relationship', 'phone');

-- Adds a resident from a booking and links the stay, in one step, so a
-- resident is never left without their stay. Runs with the caller's own
-- rights, so the rules above still decide who may do it.
create function public.add_resident(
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
security invoker
set search_path = ''
as $$
declare
  v_facility text;
  v_resident uuid;
begin
  select facility_id into v_facility from public.bookings where id = p_booking_id;
  if v_facility is null then
    raise exception 'Booking not found' using errcode = '42501';
  end if;
  insert into public.residents (facility_id, full_name, phone, id_type, id_last4, consent_text, consent_given_on)
  values (v_facility, p_full_name, p_phone, p_id_type, p_id_last4, p_consent_text, p_consent_given_on)
  returning id into v_resident;
  update public.bookings set resident_id = v_resident where id = p_booking_id;
  return v_resident;
end;
$$;

revoke execute on function public.add_resident(uuid, text, text, text, text, text, date) from public, anon;
grant execute on function public.add_resident(uuid, text, text, text, text, text, date) to authenticated;
