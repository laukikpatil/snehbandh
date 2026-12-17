-- Volunteer sign-ups from the website (phase 4, part 1, step 2).
--
-- Personal data (DPDP Act), handled like enquiries: only the website's
-- server (secret key) adds a sign-up; signed-in staff read them, change
-- their stage and add notes. Nobody can change what the person wrote.
--
-- Stage: new -> contacted -> active, or not_going_ahead (and back, to put a
-- mistake right). A sign-up that is not an active volunteer is removed one
-- year after its stage last changed; an active volunteer is kept.

create table public.volunteers (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 2 and 100),
  phone text not null check (char_length(phone) between 10 and 40),
  email text check (char_length(email) <= 200),
  help_with text[] not null check (
    cardinality(help_with) between 1 and 6
    and help_with <@ array['teaching', 'outings', 'health', 'driving', 'events', 'other']
  ),
  availability text not null check (char_length(btrim(availability)) between 2 and 300),
  message text check (char_length(message) <= 1000),
  consent_at timestamptz not null,
  consent_text text not null check (char_length(consent_text) between 10 and 500),
  alert_sent boolean not null default false,
  status text not null default 'new' check (status in ('new', 'contacted', 'active', 'not_going_ahead')),
  status_changed_at timestamptz not null default now()
);

create index volunteers_facility_status_idx on public.volunteers (facility_id, status);
create index volunteers_status_changed_idx on public.volunteers (status_changed_at);

alter table public.volunteers enable row level security;

create policy "Staff can see volunteer sign-ups"
  on public.volunteers for select to authenticated
  using ((select public.is_staff()));

create policy "Staff can change a volunteer sign-up's stage"
  on public.volunteers for update to authenticated
  using ((select public.is_staff()))
  with check ((select public.is_staff()));

revoke all on public.volunteers from anon, authenticated;
grant select on public.volunteers to authenticated;
grant update (status) on public.volunteers to authenticated;

-- Starts the keeping-period clock again whenever the stage changes.
create function public.volunteer_stage_changed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    new.status_changed_at := now();
  end if;
  return new;
end;
$$;

create trigger volunteers_stage_changed
  before update of status on public.volunteers
  for each row execute function public.volunteer_stage_changed();

-- Only stage changes are logged, never the person's details.
create trigger volunteers_log_change
  after update of status on public.volunteers
  for each row execute function public.log_change(
    'name', 'phone', 'email', 'availability', 'message', 'consent_text'
  );

-- Staff notes on a sign-up, like notes on enquiries.
alter table public.inbox_notes
  add column volunteer_id uuid references public.volunteers (id) on delete cascade;
alter table public.inbox_notes drop constraint inbox_notes_check;
alter table public.inbox_notes
  add constraint inbox_notes_one_item check (num_nonnulls(enquiry_id, visit_request_id, volunteer_id) = 1);
create index inbox_notes_volunteer_idx on public.inbox_notes (volunteer_id, created_at);
grant insert (volunteer_id) on public.inbox_notes to authenticated;

-- Removes sign-ups (and their notes) whose stage has not changed for a year,
-- unless they are an active volunteer. Leaves a change-log line without
-- personal details. Only the server may call it; it runs every night.
create function public.remove_old_volunteers()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed int;
begin
  with gone as (
    delete from public.volunteers
    where status <> 'active' and status_changed_at < now() - interval '1 year'
    returning id
  ), logged as (
    insert into public.change_log (changed_by, action, table_name, record_id, details)
    select 'keeping-period', 'removed', 'volunteers', id::text, '{"reason": "keeping_period"}'
    from gone
    returning 1
  )
  select count(*)::int into removed from logged;
  return removed;
end;
$$;

revoke execute on function public.remove_old_volunteers() from public, anon, authenticated;
grant execute on function public.remove_old_volunteers() to service_role;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    execute 'create extension if not exists pg_cron with schema pg_catalog';
    perform cron.schedule('remove-old-volunteers', '35 20 * * *', 'select public.remove_old_volunteers()');
  end if;
end;
$$;
