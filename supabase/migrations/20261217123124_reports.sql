-- Monthly reports for super admins (phase 4 part 2, step 1).
--
-- monthly_report adds up, for each of the 12 months ending with the chosen
-- month: bed nights booked and available, money received, enquiries and
-- visit requests and how many enquiries became bookings, new volunteer
-- sign-ups and events held. It returns totals only: no names, phone numbers
-- or other personal details.
--
-- Only super admins may run it; everyone else is refused.
--
-- Notes on the numbers:
-- - A booking uses its bed every night from arrival up to the night before
--   departure. Cancelled bookings are left out. A long stay with no departure
--   day counts every night from arrival onwards (it is booked).
-- - Nights available uses today's list of beds in use (rooms in use and not
--   under maintenance); bed changes are not kept with dates.
-- - Money is counted by the day it was paid; cancelled receipts are left out.
-- - Days and months are India time.

create function public.monthly_report(p_facility text, p_month date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  last_month date := date_trunc('month', p_month)::date;
  first_month date := (date_trunc('month', p_month) - interval '11 months')::date;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  usable_beds integer;
  months jsonb;
begin
  if not public.is_super_admin() then
    raise exception 'Only super admins can read reports' using errcode = '42501';
  end if;

  select count(*) into usable_beds
  from public.beds b
  join public.rooms r on r.id = b.room_id
  where r.facility_id = p_facility and b.active and r.active and r.status = 'available';

  with m as (
    select g::date as start, (g + interval '1 month')::date as next
    from generate_series(first_month, last_month, interval '1 month') g
  ),
  nights as (
    select m.start, bk.stay_length,
           sum(greatest(0, least(coalesce(bk.departure, m.next), m.next) - greatest(bk.arrival, m.start))) as n
    from m
    join public.bookings bk
      on bk.facility_id = p_facility
     and bk.status <> 'cancelled'
     and bk.arrival < m.next
     and (bk.departure is null or bk.departure > m.start)
    group by m.start, bk.stay_length
  ),
  money as (
    select m.start, p.method, sum(p.amount) as total
    from m
    join public.payments p
      on p.facility_id = p_facility
     and p.status = 'issued'
     and p.paid_on >= m.start and p.paid_on < m.next
    group by m.start, p.method
  ),
  enq as (
    select m.start,
           count(e.id) as received,
           count(e.id) filter (where exists (
             select 1 from public.bookings bk
             where bk.enquiry_id = e.id and bk.status <> 'cancelled'
           )) as booked
    from m
    join public.enquiries e
      on e.facility_id = p_facility
     and (e.created_at at time zone 'Asia/Kolkata')::date >= m.start
     and (e.created_at at time zone 'Asia/Kolkata')::date < m.next
    group by m.start
  ),
  visits as (
    select m.start, count(v.id) as received
    from m
    join public.visit_requests v
      on v.facility_id = p_facility
     and (v.created_at at time zone 'Asia/Kolkata')::date >= m.start
     and (v.created_at at time zone 'Asia/Kolkata')::date < m.next
    group by m.start
  ),
  vols as (
    select m.start, count(v.id) as signed_up
    from m
    join public.volunteers v
      on v.facility_id = p_facility
     and (v.created_at at time zone 'Asia/Kolkata')::date >= m.start
     and (v.created_at at time zone 'Asia/Kolkata')::date < m.next
    group by m.start
  ),
  evs as (
    select m.start, count(ev.id) as held
    from m
    join public.events ev
      on ev.facility_id = p_facility
     and ev.active and not ev.cancelled
     and ev.event_date >= m.start and ev.event_date < m.next
     and ev.event_date <= today
    group by m.start
  )
  select jsonb_agg(jsonb_build_object(
    'month', to_char(m.start, 'YYYY-MM'),
    'nights_available', usable_beds * (m.next - m.start),
    'nights_short', coalesce((select n from nights where nights.start = m.start and stay_length = 'short'), 0),
    'nights_long', coalesce((select n from nights where nights.start = m.start and stay_length = 'long'), 0),
    'money_cash', coalesce((select total from money where money.start = m.start and method = 'cash'), 0),
    'money_upi', coalesce((select total from money where money.start = m.start and method = 'upi'), 0),
    'money_bank', coalesce((select total from money where money.start = m.start and method = 'bank'), 0),
    'money_online', coalesce((select total from money where money.start = m.start and method = 'online'), 0),
    'enquiries', coalesce((select received from enq where enq.start = m.start), 0),
    'enquiries_booked', coalesce((select booked from enq where enq.start = m.start), 0),
    'visits', coalesce((select received from visits where visits.start = m.start), 0),
    'volunteers_new', coalesce((select signed_up from vols where vols.start = m.start), 0),
    'events_held', coalesce((select held from evs where evs.start = m.start), 0)
  ) order by m.start)
  into months
  from m;

  return jsonb_build_object(
    'months', months,
    'active_volunteers', (
      select count(*) from public.volunteers
      where facility_id = p_facility and status = 'active'
    )
  );
end;
$$;

revoke execute on function public.monthly_report(text, date) from public, anon;
grant execute on function public.monthly_report(text, date) to authenticated;
