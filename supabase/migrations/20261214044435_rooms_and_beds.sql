-- Room types, rooms and beds (phase 2, step 2).
--
-- A room type (e.g. "Twin room") has a name, a description and "from"
-- prices shown on the public website. Each room belongs to a type and a
-- facility, and has one or more beds; a stay will take one bed (step 4).
-- Nothing is ever deleted, only made inactive, so the change log and past
-- bookings keep their meaning.
--
-- Who may do what:
--   - anyone (the public website): read active room types and their prices
--   - staff: read everything, and mark a room as available or under
--     maintenance
--   - super admins: add and change room types, rooms and beds

create table public.room_types (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  name text not null check (char_length(name) between 2 and 60),
  description text not null default '' check (char_length(description) <= 500),
  -- Whole rupees; null shows "to be added" on the website.
  from_per_day integer check (from_per_day between 0 and 1000000),
  from_per_month integer check (from_per_month between 0 and 10000000),
  sort_order smallint not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  room_type_id uuid not null references public.room_types (id),
  label text not null check (char_length(label) between 1 and 20),
  status text not null default 'available' check (status in ('available', 'maintenance')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (facility_id, label)
);

create table public.beds (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id),
  label text not null check (label ~ '^[A-Z]$'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (room_id, label)
);

create index rooms_type_idx on public.rooms (room_type_id);
create index beds_room_idx on public.beds (room_id);

-- A room's type must belong to the same facility as the room.
create function public.room_type_same_facility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.room_types t
    where t.id = new.room_type_id and t.facility_id = new.facility_id
  ) then
    raise exception 'Room type belongs to another facility';
  end if;
  return new;
end;
$$;

create trigger rooms_type_same_facility
  before insert or update of room_type_id, facility_id on public.rooms
  for each row execute function public.room_type_same_facility();

-- Ordinary staff may change a room's status and nothing else.
create function public.staff_change_status_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_super_admin()
     and (to_jsonb(new) - 'status') is distinct from (to_jsonb(old) - 'status') then
    raise exception 'Only super admins can change rooms'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger rooms_staff_change_status_only
  before update on public.rooms
  for each row execute function public.staff_change_status_only();

alter table public.room_types enable row level security;
alter table public.rooms enable row level security;
alter table public.beds enable row level security;

create policy "Anyone can see active room types"
  on public.room_types for select to anon
  using (active);

create policy "Staff can see all room types"
  on public.room_types for select to authenticated
  using ((select public.is_staff()));

create policy "Super admins can add room types"
  on public.room_types for insert to authenticated
  with check ((select public.is_super_admin()));

create policy "Super admins can change room types"
  on public.room_types for update to authenticated
  using ((select public.is_super_admin()))
  with check ((select public.is_super_admin()));

create policy "Staff can see rooms"
  on public.rooms for select to authenticated
  using ((select public.is_staff()));

create policy "Super admins can add rooms"
  on public.rooms for insert to authenticated
  with check ((select public.is_super_admin()));

create policy "Staff can change rooms (status only, unless super admin)"
  on public.rooms for update to authenticated
  using ((select public.is_staff()))
  with check ((select public.is_staff()));

create policy "Staff can see beds"
  on public.beds for select to authenticated
  using ((select public.is_staff()));

create policy "Super admins can add beds"
  on public.beds for insert to authenticated
  with check ((select public.is_super_admin()));

create policy "Super admins can change beds"
  on public.beds for update to authenticated
  using ((select public.is_super_admin()))
  with check ((select public.is_super_admin()));

revoke all on public.room_types, public.rooms, public.beds from anon, authenticated;
grant select (id, facility_id, name, description, from_per_day, from_per_month, sort_order)
  on public.room_types to anon;
grant select, insert on public.room_types, public.rooms, public.beds to authenticated;
grant update (name, description, from_per_day, from_per_month, sort_order, active)
  on public.room_types to authenticated;
grant update (room_type_id, label, status, active) on public.rooms to authenticated;
grant update (active) on public.beds to authenticated;

create trigger room_types_log_change
  after insert or update on public.room_types
  for each row execute function public.log_change();

create trigger rooms_log_change
  after insert or update on public.rooms
  for each row execute function public.log_change();

create trigger beds_log_change
  after insert or update on public.beds
  for each row execute function public.log_change();

-- Adds or changes a room and its number of beds in one step, so a room is
-- never left half-saved. Beds are labelled A, B, C… When the number goes
-- down, the last beds are made inactive (never deleted); when it goes up
-- again, they come back. Runs with the caller's own rights, so the rules
-- above still decide who may do it.
create function public.save_room(
  p_id uuid,
  p_room_type_id uuid,
  p_label text,
  p_beds integer,
  p_active boolean default true
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_room_id uuid := p_id;
  v_facility text;
  v_letter text;
begin
  if not public.is_super_admin() then
    raise exception 'Only super admins can change rooms' using errcode = '42501';
  end if;
  if p_beds is null or p_beds not between 1 and 6 then
    raise exception 'A room has 1 to 6 beds' using errcode = '22023';
  end if;
  select facility_id into v_facility from public.room_types where id = p_room_type_id;
  if v_facility is null then
    raise exception 'Unknown room type' using errcode = '22023';
  end if;

  if v_room_id is null then
    insert into public.rooms (facility_id, room_type_id, label, active)
    values (v_facility, p_room_type_id, p_label, coalesce(p_active, true))
    returning id into v_room_id;
  else
    update public.rooms
    set room_type_id = p_room_type_id, label = p_label, active = coalesce(p_active, true)
    where id = v_room_id
      and (room_type_id, label, active) is distinct from (p_room_type_id, p_label, coalesce(p_active, true));
    if not exists (select 1 from public.rooms where id = v_room_id) then
      raise exception 'Room not found' using errcode = '42501';
    end if;
  end if;

  for i in 1..6 loop
    v_letter := chr(64 + i);
    if i <= p_beds then
      insert into public.beds (room_id, label) values (v_room_id, v_letter)
      on conflict (room_id, label) do nothing;
      update public.beds set active = true
      where room_id = v_room_id and label = v_letter and not active;
    else
      update public.beds set active = false
      where room_id = v_room_id and label = v_letter and active;
    end if;
  end loop;
  return v_room_id;
end;
$$;

revoke execute on function public.save_room(uuid, uuid, text, integer, boolean) from public, anon;
grant execute on function public.save_room(uuid, uuid, text, integer, boolean) to authenticated;
