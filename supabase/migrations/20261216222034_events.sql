-- Events on the public Events page (phase 4, part 1). Staff add, change,
-- cancel and hide them; visitors see the ones that are shown. Nothing is
-- deleted from the website, and every change goes in the change log.

create table public.events (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  event_date date not null,
  start_time time,
  end_time time,
  place text not null check (char_length(btrim(place)) between 2 and 150),
  description text not null check (char_length(btrim(description)) between 3 and 2000),
  cancelled boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (end_time is null or (start_time is not null and end_time > start_time))
);

create index events_facility_date_idx on public.events (facility_id, event_date);

alter table public.events enable row level security;

create policy "Visitors can read shown events" on public.events for select to anon using (active);
create policy "Staff can read all events" on public.events for select to authenticated
  using (active or (select public.is_staff()));
create policy "Staff can add events" on public.events for insert to authenticated with check ((select public.is_staff()));
create policy "Staff can change events" on public.events for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

revoke all on public.events from anon, authenticated;
grant select (id, facility_id, title, event_date, start_time, end_time, place, description, cancelled, active)
  on public.events to anon;
grant select on public.events to authenticated;
grant insert (facility_id, title, event_date, start_time, end_time, place, description, cancelled, active)
  on public.events to authenticated;
grant update (title, event_date, start_time, end_time, place, description, cancelled, active)
  on public.events to authenticated;

create trigger events_log_change after insert or update on public.events
  for each row execute function public.log_change();

-- An event can have a photograph, stored like the others.
alter table public.photos add column event_id uuid references public.events (id);
alter table public.photos drop constraint photos_place_check;
alter table public.photos add constraint photos_place_check
  check (place in ('home', 'gallery', 'room', 'team', 'event'));
alter table public.photos add constraint photos_event_check check ((place = 'event') = (event_id is not null));
create index photos_event_idx on public.photos (event_id) where event_id is not null;

grant select (event_id) on public.photos to anon;
grant insert (event_id) on public.photos to authenticated;
