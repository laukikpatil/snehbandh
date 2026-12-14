-- Website content that staff edit (phase 2, step 6): contact details and
-- page text, the Questions page, the team, and photographs.
--
-- Visitors can read what is shown on the website; only active staff can
-- change it. Nothing is deleted: questions, team members and photos are
-- hidden instead, so a mistake can be undone. Every change is logged.
-- This is public content, so the log keeps the full text.

-- One row per piece of text, e.g. the main phone number or "Our story".
-- An empty value means "not given yet": the website shows its placeholder.
create table public.site_text (
  id uuid not null unique default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  key text not null check (key in (
    'phone_main', 'phone_other', 'whatsapp', 'email', 'visiting_hours',
    'directions_road', 'directions_rail', 'home_intro', 'about_story', 'about_mission'
  )),
  value text not null check (char_length(value) <= 3000),
  updated_by text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  updated_at timestamptz not null default now(),
  primary key (facility_id, key)
);

create table public.faq_items (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  question text not null check (char_length(btrim(question)) between 3 and 200),
  answer text not null check (char_length(btrim(answer)) between 3 and 2000),
  sort_order integer not null default 0 check (sort_order between 0 and 999),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.team_members (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  name text not null check (char_length(btrim(name)) between 2 and 100),
  role text not null check (char_length(btrim(role)) between 2 and 100),
  sort_order integer not null default 0 check (sort_order between 0 and 999),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- A photograph in the "photos" storage bucket and where it is shown: the
-- top of the home page, the gallery, a room type, or a team member.
create table public.photos (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  path text not null unique check (path ~ '^[0-9a-f-]{36}\.jpg$'),
  place text not null check (place in ('home', 'gallery', 'room', 'team')),
  room_type_id uuid references public.room_types (id),
  team_member_id uuid references public.team_members (id),
  alt_text text not null check (char_length(btrim(alt_text)) between 3 and 200),
  sort_order integer not null default 0 check (sort_order between 0 and 999),
  active boolean not null default true,
  created_by text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  created_at timestamptz not null default now(),
  check ((place = 'room') = (room_type_id is not null)),
  check ((place = 'team') = (team_member_id is not null))
);

create index faq_items_facility_idx on public.faq_items (facility_id, sort_order);
create index team_members_facility_idx on public.team_members (facility_id, sort_order);
create index photos_facility_place_idx on public.photos (facility_id, place, sort_order);

alter table public.site_text enable row level security;
alter table public.faq_items enable row level security;
alter table public.team_members enable row level security;
alter table public.photos enable row level security;

create policy "Anyone can read the website's text" on public.site_text for select to anon, authenticated using (true);
create policy "Staff can add text" on public.site_text for insert to authenticated with check ((select public.is_staff()));
create policy "Staff can change text" on public.site_text for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

create policy "Visitors can read shown questions" on public.faq_items for select to anon using (active);
create policy "Staff can read all questions" on public.faq_items for select to authenticated
  using (active or (select public.is_staff()));
create policy "Staff can add questions" on public.faq_items for insert to authenticated with check ((select public.is_staff()));
create policy "Staff can change questions" on public.faq_items for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

create policy "Visitors can read shown team members" on public.team_members for select to anon using (active);
create policy "Staff can read all team members" on public.team_members for select to authenticated
  using (active or (select public.is_staff()));
create policy "Staff can add team members" on public.team_members for insert to authenticated with check ((select public.is_staff()));
create policy "Staff can change team members" on public.team_members for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

create policy "Visitors can read shown photos" on public.photos for select to anon using (active);
create policy "Staff can read all photos" on public.photos for select to authenticated
  using (active or (select public.is_staff()));
create policy "Staff can add photos in their own name" on public.photos for insert to authenticated
  with check ((select public.is_staff()) and created_by = lower(coalesce(auth.jwt() ->> 'email', '')));
create policy "Staff can change photos" on public.photos for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

revoke all on public.site_text, public.faq_items, public.team_members, public.photos from anon, authenticated;
grant select (facility_id, key, value) on public.site_text to anon;
grant select on public.site_text to authenticated;
grant insert (facility_id, key, value) on public.site_text to authenticated;
grant update (value) on public.site_text to authenticated;

grant select (id, facility_id, question, answer, sort_order, active) on public.faq_items to anon;
grant select on public.faq_items to authenticated;
grant insert (facility_id, question, answer, sort_order, active) on public.faq_items to authenticated;
grant update (question, answer, sort_order, active) on public.faq_items to authenticated;

grant select (id, facility_id, name, role, sort_order, active) on public.team_members to anon;
grant select on public.team_members to authenticated;
grant insert (facility_id, name, role, sort_order, active) on public.team_members to authenticated;
grant update (name, role, sort_order, active) on public.team_members to authenticated;

grant select (id, facility_id, path, place, room_type_id, team_member_id, alt_text, sort_order, active) on public.photos to anon;
grant select on public.photos to authenticated;
grant insert (facility_id, path, place, room_type_id, team_member_id, alt_text, sort_order) on public.photos to authenticated;
grant update (alt_text, sort_order, active) on public.photos to authenticated;

-- Keeps the "last changed by" of a piece of text up to date.
create function public.site_text_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_by := lower(coalesce(auth.jwt() ->> 'email', ''));
  new.updated_at := now();
  return new;
end;
$$;

create trigger site_text_touch before insert or update on public.site_text
  for each row execute function public.site_text_touch();

create trigger site_text_log_change after insert or update on public.site_text
  for each row execute function public.log_change();
create trigger faq_items_log_change after insert or update on public.faq_items
  for each row execute function public.log_change();
create trigger team_members_log_change after insert or update on public.team_members
  for each row execute function public.log_change();
create trigger photos_log_change after insert or update on public.photos
  for each row execute function public.log_change();

-- The bucket the photographs are stored in. Anyone can view a photo by its
-- address; only active staff can upload, and nobody can overwrite or
-- delete one from the website. Photos are resized to JPEG in the browser
-- before upload, so 3 MB is plenty.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 3145728, array['image/jpeg']);

create policy "Staff can upload website photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (select public.is_staff()));
