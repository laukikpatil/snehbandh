-- Facilities and stay enquiries.
--
-- Every enquiry belongs to a facility. There is one facility today (Kagal);
-- more can be added later without changing the enquiries table.
--
-- Enquiries hold personal data (DPDP Act). Row-level security is on and no
-- policy grants access, so the public website keys can neither read nor
-- write them. Only the website's server, using the secret key, can add an
-- enquiry. Staff access arrives with staff login in phase 2.

create table public.facilities (
  id text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  name text not null check (char_length(name) between 2 and 100),
  created_at timestamptz not null default now()
);

insert into public.facilities (id, name) values ('kagal', 'Snehabandh, Kagal');

create table public.enquiries (
  id uuid primary key default gen_random_uuid(),
  facility_id text not null references public.facilities (id),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 2 and 100),
  phone text not null check (char_length(phone) between 10 and 40),
  stay_for text not null check (stay_for in ('self', 'relative', 'other')),
  stay_length text not null check (stay_length in ('short', 'long')),
  preferred_dates text check (char_length(preferred_dates) <= 200),
  room_type text not null check (char_length(room_type) between 1 and 40),
  message text check (char_length(message) <= 1000),
  -- Consent: when it was given and the exact wording the visitor agreed to.
  consent_at timestamptz not null,
  consent_text text not null check (char_length(consent_text) between 10 and 500),
  -- Whether the email alert reached the NGO inbox, so missed alerts can be found.
  alert_sent boolean not null default false
);

create index enquiries_facility_created_idx
  on public.enquiries (facility_id, created_at desc);

alter table public.facilities enable row level security;
alter table public.enquiries enable row level security;

revoke all on public.facilities, public.enquiries from anon, authenticated;
