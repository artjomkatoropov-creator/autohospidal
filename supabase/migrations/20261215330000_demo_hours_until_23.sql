-- DEMO: online booking offers times until 23:00 for the sales demo.
-- Revert before release (normal closing time 18:00): see docs/launch-checklist.md.

create or replace function public.public_booking_slots(p_slug text, p_service_id uuid, p_date date)
returns text[] language plpgsql stable security definer set search_path = '' as $$
declare
  s public.booking_settings;
  v_duration integer;
  v_today date := (now() at time zone 'Europe/Tallinn')::date;
  v_start timestamptz;
  v_slots text[] := '{}';
  m integer;
begin
  select * into s from public.booking_settings where slug = lower(p_slug) and enabled;
  if not found or p_date is null or p_date < v_today or p_date > v_today + s.days_ahead
     or extract(isodow from p_date) > 5 then
    return v_slots;
  end if;
  select coalesce(duration_min, 60) into v_duration
  from public.service_catalog
  where id = p_service_id and company_id = s.company_id and is_active and bookable;
  if not found then
    return v_slots;
  end if;

  m := 9 * 60;
  while m + v_duration <= 23 * 60 loop
    v_start := (p_date + make_interval(mins => m))::timestamp at time zone 'Europe/Tallinn';
    if v_start > now() + interval '1 hour' and (
      select count(*) from public.appointments a
      where a.company_id = s.company_id
        and a.status in ('scheduled', 'arrived')
        and tstzrange(a.starts_at, a.ends_at) && tstzrange(v_start, v_start + make_interval(mins => v_duration))
    ) < s.capacity then
      v_slots := v_slots || to_char(v_start at time zone 'Europe/Tallinn', 'HH24:MI');
    end if;
    m := m + 30;
  end loop;
  return v_slots;
end;
$$;
