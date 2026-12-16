-- Enquiries and visit requests are kept for one year, then removed, as the
-- privacy notice says ("kept for up to one year so that we can follow up,
-- then removed").
--
-- remove_old_enquiries() deletes those received more than a year ago, with
-- their staff notes. A booking made from an old enquiry keeps everything it
-- holds itself; only its link to the enquiry is cleared. Each removal leaves
-- a change-log line with no personal details. It runs every night at 2 am
-- India time where pg_cron is available (Supabase), and only the server may
-- call it.

alter table public.inbox_notes
  drop constraint inbox_notes_enquiry_id_fkey,
  add constraint inbox_notes_enquiry_id_fkey
    foreign key (enquiry_id) references public.enquiries (id) on delete cascade,
  drop constraint inbox_notes_visit_request_id_fkey,
  add constraint inbox_notes_visit_request_id_fkey
    foreign key (visit_request_id) references public.visit_requests (id) on delete cascade;

alter table public.bookings
  drop constraint bookings_enquiry_id_fkey,
  add constraint bookings_enquiry_id_fkey
    foreign key (enquiry_id) references public.enquiries (id) on delete set null;

create index enquiries_created_idx on public.enquiries (created_at);
create index visit_requests_created_idx on public.visit_requests (created_at);

create function public.remove_old_enquiries()
returns table (enquiries_removed int, visit_requests_removed int)
language plpgsql
security definer
set search_path = ''
as $$
declare
  cutoff timestamptz := now() - interval '1 year';
  e int;
  v int;
begin
  -- Booking changes this causes are logged as made by the keeping period.
  perform set_config('request.jwt.claims', '{"email": "keeping-period"}', true);

  with gone as (
    delete from public.enquiries where created_at < cutoff returning id
  ), logged as (
    insert into public.change_log (changed_by, action, table_name, record_id, details)
    select 'keeping-period', 'removed', 'enquiries', id::text, '{"reason": "keeping_period"}'
    from gone
    returning 1
  )
  select count(*)::int into e from logged;

  with gone as (
    delete from public.visit_requests where created_at < cutoff returning id
  ), logged as (
    insert into public.change_log (changed_by, action, table_name, record_id, details)
    select 'keeping-period', 'removed', 'visit_requests', id::text, '{"reason": "keeping_period"}'
    from gone
    returning 1
  )
  select count(*)::int into v from logged;

  return query select e, v;
end;
$$;

revoke execute on function public.remove_old_enquiries() from public, anon, authenticated;
grant execute on function public.remove_old_enquiries() to service_role;

-- Every night at 02:00 India time (20:30 UTC). Skipped where pg_cron is not
-- available, such as the in-memory test database.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    execute 'create extension if not exists pg_cron with schema pg_catalog';
    perform cron.schedule('remove-old-enquiries', '30 20 * * *', 'select public.remove_old_enquiries()');
  end if;
end;
$$;
