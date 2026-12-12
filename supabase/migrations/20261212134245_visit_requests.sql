-- Requests to visit a facility before deciding on a stay.
--
-- Personal data (DPDP Act), locked like enquiries: row-level security is on
-- and no policy grants access, so only the website's server (secret key)
-- can add a request. Staff access arrives with staff login in phase 2.

create table public.visit_requests (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 2 and 100),
  phone text not null check (char_length(phone) between 10 and 40),
  visit_date date not null,
  time_of_day text not null check (time_of_day in ('morning', 'afternoon', 'evening')),
  visitors smallint not null check (visitors between 1 and 10),
  consent_at timestamptz not null,
  consent_text text not null check (char_length(consent_text) between 10 and 500),
  alert_sent boolean not null default false
);

create index visit_requests_facility_date_idx
  on public.visit_requests (facility_id, visit_date);

alter table public.visit_requests enable row level security;

revoke all on public.visit_requests from anon, authenticated;
