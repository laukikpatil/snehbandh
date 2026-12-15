-- A resident's own data (phase 3, step 3).
--
-- India's DPDP Act lets a resident see what is held about them and have it
-- removed. Snehabandh also keeps personal details only for a year after a
-- resident's last stay (the owner's decision, 15 December 2026).
--
-- Removing a resident's details clears their phone number, ID, emergency
-- contacts and health notes, and the phone number on their past stays. Their
-- name stays on those stays and on payment receipts, which the accounts need,
-- and so does the record of their consent. Only super admins can remove, and
-- never while the resident has a stay that is booked or under way.

alter table public.residents
  add column details_removed_on date,
  add column removal_reason text check (removal_reason in ('request', 'keeping_period')),
  add check ((details_removed_on is null) = (removal_reason is null));

-- A stay whose details were removed has no phone number.
alter table public.bookings alter column guest_phone drop not null;

-- Removal may clear the phone on a finished stay; nothing else may.
create or replace function public.booking_stage_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status and not (
    (old.status = 'reserved' and new.status in ('checked_in', 'cancelled'))
    or (old.status = 'checked_in' and new.status = 'checked_out')
  ) then
    raise exception 'A booking cannot go from % to %', old.status, new.status
      using errcode = '23514', hint = 'stage';
  end if;
  if old.status <> 'reserved'
     and (new.bed_id, new.arrival, new.guest_name)
         is distinct from (old.bed_id, old.arrival, old.guest_name) then
    raise exception 'Only a reserved booking can be changed' using errcode = '23514', hint = 'stage';
  end if;
  if old.status <> 'reserved'
     and new.guest_phone is distinct from old.guest_phone
     and not (new.guest_phone is null and current_setting('snehabandh.removing_details', true) = 'on') then
    raise exception 'Only a reserved booking can be changed' using errcode = '23514', hint = 'stage';
  end if;
  if new.guest_phone is null and old.guest_phone is not null
     and current_setting('snehabandh.removing_details', true) is distinct from 'on' then
    raise exception 'A booking needs a phone number' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Removing contacts and health notes is logged too (without copying them).
create trigger emergency_contacts_log_removal
  after delete on public.emergency_contacts
  for each row execute function public.log_change('name', 'relationship', 'phone');
create trigger health_notes_log_removal
  after delete on public.health_notes
  for each row execute function public.log_change('doctor_name', 'doctor_phone', 'medicines', 'allergies', 'care_needs');

-- Clears a resident's personal details. Super admins only.
create function public.remove_resident_details(p_resident_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Only super admins can remove a resident''s details' using errcode = '42501';
  end if;
  if p_reason is null or p_reason not in ('request', 'keeping_period') then
    raise exception 'Please give the reason' using errcode = '23514';
  end if;
  if not exists (select 1 from public.residents where id = p_resident_id and details_removed_on is null) then
    raise exception 'No such resident, or already removed' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.bookings
    where resident_id = p_resident_id and status in ('reserved', 'checked_in')
  ) then
    raise exception 'The resident has a stay booked or under way' using errcode = '23514', hint = 'live_stay';
  end if;
  if p_reason = 'keeping_period' and not public.resident_past_keeping(p_resident_id) then
    raise exception 'The keeping period has not ended' using errcode = '23514', hint = 'too_soon';
  end if;

  perform set_config('snehabandh.removing_details', 'on', true);
  delete from public.emergency_contacts where resident_id = p_resident_id;
  delete from public.health_notes where id = p_resident_id;
  update public.bookings set guest_phone = null where resident_id = p_resident_id and guest_phone is not null;
  update public.residents
     set phone = null, id_type = null, id_last4 = null,
         details_removed_on = public.today_in_india(), removal_reason = p_reason
   where id = p_resident_id;
  perform set_config('snehabandh.removing_details', 'off', true);
end;
$$;

-- True once a year has passed since the resident's last stay ended (or
-- was cancelled), and they have no stay booked or under way.
create function public.resident_past_keeping(p_resident_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_staff()
    and not exists (
      select 1 from public.bookings
      where resident_id = p_resident_id and status in ('reserved', 'checked_in')
    )
    and coalesce((
      select max(coalesce(departure, arrival)) from public.bookings where resident_id = p_resident_id
    ), (select (created_at at time zone 'Asia/Kolkata')::date from public.residents where id = p_resident_id))
      <= public.today_in_india() - interval '1 year'
$$;

-- Residents whose keeping period has ended and whose details are still held.
create function public.residents_past_keeping()
returns table (id uuid, full_name text, last_day date)
language sql
stable
security invoker
set search_path = ''
as $$
  select r.id, r.full_name,
         coalesce(max(coalesce(b.departure, b.arrival)), (r.created_at at time zone 'Asia/Kolkata')::date) as last_day
  from public.residents r
  left join public.bookings b on b.resident_id = r.id
  where r.details_removed_on is null
    and public.resident_past_keeping(r.id)
  group by r.id, r.full_name, r.created_at
  order by last_day
$$;

revoke execute on function public.remove_resident_details(uuid, text) from public, anon;
grant execute on function public.remove_resident_details(uuid, text) to authenticated;
revoke execute on function public.resident_past_keeping(uuid) from public, anon;
grant execute on function public.resident_past_keeping(uuid) to authenticated;
revoke execute on function public.residents_past_keeping() from public, anon;
grant execute on function public.residents_past_keeping() to authenticated;
