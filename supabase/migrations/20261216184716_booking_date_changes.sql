-- Changing a booking's dates (staff "Change dates" button).
--
-- A reserved booking may change its stay length, arrival and departure; a
-- guest who is staying may change only the departure (stay longer or leave
-- sooner). Finished and cancelled bookings keep their dates. A new arrival
-- cannot be in the past, and a staying guest's new departure must be after
-- today (to leave today, staff check the guest out). The no-double-booking
-- rule on the table still refuses dates that clash with another booking.

create function public.booking_date_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.arrival, new.departure, new.stay_length)
     is not distinct from (old.arrival, old.departure, old.stay_length) then
    return new;
  end if;
  -- Checking out sets the departure itself (public.check_out).
  if old.status = 'checked_in' and new.status = 'checked_out' then
    return new;
  end if;
  if old.status not in ('reserved', 'checked_in') then
    raise exception 'A finished booking keeps its dates' using errcode = '23514', hint = 'stage';
  end if;
  if new.arrival is distinct from old.arrival and new.arrival < public.today_in_india() then
    raise exception 'The arrival cannot be in the past' using errcode = '23514', hint = 'past_date';
  end if;
  if new.status = 'checked_in'
     and new.departure is distinct from old.departure
     and new.departure is not null
     and new.departure <= public.today_in_india() then
    raise exception 'To leave today, check the guest out' using errcode = '23514', hint = 'past_date';
  end if;
  return new;
end;
$$;

create trigger bookings_date_rules
  before update of arrival, departure, stay_length on public.bookings
  for each row execute function public.booking_date_rules();

grant update (arrival, stay_length) on public.bookings to authenticated;
