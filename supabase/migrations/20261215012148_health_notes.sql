-- Health notes (phase 3, step 2).
--
-- One set of notes per resident: their doctor, medicines, allergies and
-- care needs. These are the most protected details on the site: only care
-- staff and super admins (is_care_staff) can read or change them, the
-- change log records that the notes changed but never copies them, and they
-- are never put in web addresses or emails.

create table public.health_notes (
  -- The resident's own id, so there is only ever one set of notes each.
  id uuid primary key references public.residents (id),
  facility_id text not null references public.facilities (id),
  doctor_name text check (doctor_name is null or char_length(btrim(doctor_name)) between 2 and 100),
  doctor_phone text check (doctor_phone is null or char_length(doctor_phone) between 10 and 40),
  medicines text check (medicines is null or char_length(medicines) <= 2000),
  allergies text check (allergies is null or char_length(allergies) <= 1000),
  care_needs text check (care_needs is null or char_length(care_needs) <= 2000),
  updated_at timestamptz not null default now(),
  updated_by text not null default ''
);

-- Who changed the notes and when is always set here, never by the caller.
create function public.health_notes_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(nullif(lower(auth.jwt() ->> 'email'), ''), 'system');
  if tg_op = 'INSERT' then
    select r.facility_id into new.facility_id from public.residents r where r.id = new.id;
  else
    new.facility_id := old.facility_id;
  end if;
  return new;
end;
$$;

create trigger health_notes_stamp
  before insert or update on public.health_notes
  for each row execute function public.health_notes_stamp();

alter table public.health_notes enable row level security;

create policy "Care staff can see health notes"
  on public.health_notes for select to authenticated
  using ((select public.is_care_staff()));
create policy "Care staff can add health notes"
  on public.health_notes for insert to authenticated
  with check ((select public.is_care_staff()));
create policy "Care staff can change health notes"
  on public.health_notes for update to authenticated
  using ((select public.is_care_staff()))
  with check ((select public.is_care_staff()));

revoke all on public.health_notes from anon, authenticated;
grant select on public.health_notes to authenticated;
grant insert (id, doctor_name, doctor_phone, medicines, allergies, care_needs)
  on public.health_notes to authenticated;
grant update (doctor_name, doctor_phone, medicines, allergies, care_needs)
  on public.health_notes to authenticated;

create trigger health_notes_log_change
  after insert or update on public.health_notes
  for each row execute function public.log_change(
    'doctor_name', 'doctor_phone', 'medicines', 'allergies', 'care_needs'
  );

-- Saves a resident's notes, adding them the first time. Runs with the
-- caller's own rights, so only care staff and super admins can use it.
create function public.save_health_notes(
  p_resident_id uuid,
  p_doctor_name text,
  p_doctor_phone text,
  p_medicines text,
  p_allergies text,
  p_care_needs text
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.is_care_staff() then
    raise exception 'Only care staff can change health notes' using errcode = '42501';
  end if;
  insert into public.health_notes (id, doctor_name, doctor_phone, medicines, allergies, care_needs)
  values (p_resident_id, p_doctor_name, p_doctor_phone, p_medicines, p_allergies, p_care_needs)
  on conflict (id) do update set
    doctor_name = excluded.doctor_name,
    doctor_phone = excluded.doctor_phone,
    medicines = excluded.medicines,
    allergies = excluded.allergies,
    care_needs = excluded.care_needs;
end;
$$;

revoke execute on function public.save_health_notes(uuid, text, text, text, text, text) from public, anon;
grant execute on function public.save_health_notes(uuid, text, text, text, text, text) to authenticated;
