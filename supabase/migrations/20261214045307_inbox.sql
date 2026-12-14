-- The enquiries and visits inbox (phase 2, step 3).
--
-- Staff can now read stay enquiries and visit requests, change their status,
-- and add notes. They cannot change what the visitor wrote, and nothing is
-- deleted. Every status change goes into the change log, without the
-- visitor's personal details. Adding a new enquiry or visit request is still
-- done only by the website's server.
--
-- Enquiry status:  new -> reviewed -> approved or declined
-- Visit status:    new -> confirmed -> visited, or cancelled
-- Staff may move between any of these, so a mistake can be put right.

alter table public.enquiries
  add column status text not null default 'new'
    check (status in ('new', 'reviewed', 'approved', 'declined')),
  add column decline_reason text check (char_length(decline_reason) <= 300);

alter table public.visit_requests
  add column status text not null default 'new'
    check (status in ('new', 'confirmed', 'visited', 'cancelled'));

create index enquiries_facility_status_idx on public.enquiries (facility_id, status);
create index visit_requests_facility_status_idx on public.visit_requests (facility_id, status);

create policy "Staff can see enquiries"
  on public.enquiries for select to authenticated
  using ((select public.is_staff()));

create policy "Staff can change an enquiry's status"
  on public.enquiries for update to authenticated
  using ((select public.is_staff()))
  with check ((select public.is_staff()));

create policy "Staff can see visit requests"
  on public.visit_requests for select to authenticated
  using ((select public.is_staff()));

create policy "Staff can change a visit request's status"
  on public.visit_requests for update to authenticated
  using ((select public.is_staff()))
  with check ((select public.is_staff()));

grant select on public.enquiries, public.visit_requests to authenticated;
grant update (status, decline_reason) on public.enquiries to authenticated;
grant update (status) on public.visit_requests to authenticated;

-- A decline reason only belongs to a declined enquiry.
create function public.clear_decline_reason()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status <> 'declined' then
    new.decline_reason := null;
  end if;
  return new;
end;
$$;

create trigger enquiries_clear_decline_reason
  before update of status, decline_reason on public.enquiries
  for each row execute function public.clear_decline_reason();

-- Only status changes are logged; the arguments name the personal columns
-- the log must never copy.
create trigger enquiries_log_change
  after update of status, decline_reason on public.enquiries
  for each row execute function public.log_change(
    'name', 'phone', 'preferred_dates', 'message', 'consent_text', 'decline_reason'
  );

create trigger visit_requests_log_change
  after update of status on public.visit_requests
  for each row execute function public.log_change('name', 'phone', 'consent_text');

-- Notes staff add to an enquiry or a visit request: who wrote what, and
-- when. Notes cannot be changed or deleted, so the history stays honest.
create table public.inbox_notes (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid references public.enquiries (id),
  visit_request_id uuid references public.visit_requests (id),
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  written_by text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  created_at timestamptz not null default now(),
  check (num_nonnulls(enquiry_id, visit_request_id) = 1)
);

create index inbox_notes_enquiry_idx on public.inbox_notes (enquiry_id, created_at);
create index inbox_notes_visit_idx on public.inbox_notes (visit_request_id, created_at);

alter table public.inbox_notes enable row level security;

create policy "Staff can read notes"
  on public.inbox_notes for select to authenticated
  using ((select public.is_staff()));

create policy "Staff can add notes in their own name"
  on public.inbox_notes for insert to authenticated
  with check (
    (select public.is_staff())
    and written_by = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

revoke all on public.inbox_notes from anon, authenticated;
grant select on public.inbox_notes to authenticated;
grant insert (enquiry_id, visit_request_id, body) on public.inbox_notes to authenticated;
