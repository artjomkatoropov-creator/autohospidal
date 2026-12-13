-- Step 13: online booking for the company's website.
--
-- The public (not logged in) can ONLY call three functions below. They
-- never return personal data: company contacts, bookable services and free
-- start times. Tables stay closed to anon.
--
-- Abuse limits: max 3 online bookings per phone per day, max 20 per company
-- per hour, only Mon–Fri 9–18 (Europe/Tallinn), from 1 hour to N days ahead.

create table public.booking_settings (
  company_id   uuid primary key references public.companies (id) on delete cascade,
  enabled      boolean not null default false,
  slug         text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,40}$'),
  capacity     smallint not null default 2 check (capacity between 1 and 20),
  days_ahead   smallint not null default 30 check (days_ahead between 1 and 90),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create trigger booking_settings_set_updated_at
  before update on public.booking_settings
  for each row execute function public.set_updated_at();

revoke all on table public.booking_settings from anon, authenticated;
grant select on table public.booking_settings to authenticated;
grant insert (company_id, enabled, slug, capacity, days_ahead) on table public.booking_settings to authenticated;
grant update (enabled, slug, capacity, days_ahead) on table public.booking_settings to authenticated;

alter table public.booking_settings enable row level security;

create policy "booking_settings_select" on public.booking_settings
  for select to authenticated
  using (company_id = (select public.current_company_id()));

create policy "booking_settings_write_manager" on public.booking_settings
  for all to authenticated
  using (company_id = (select public.current_company_id()) and (select public.is_manager()))
  with check (company_id = (select public.current_company_id()) and (select public.is_manager()));

-- Which catalog services can be booked online.
alter table public.service_catalog add column bookable boolean not null default false;
grant update (bookable) on table public.service_catalog to authenticated;

-- Online bookings keep what the visitor typed.
alter table public.appointments
  add column source        text not null default 'staff' check (source in ('staff', 'online')),
  add column contact_email text check (contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(contact_email) <= 254),
  add column car_text      text check (char_length(car_text) <= 100);

grant update (contact_email, car_text) on table public.appointments to authenticated;
create index appointments_online_idx on public.appointments (company_id, created_at desc) where source = 'online';


-- ---------------------------------------------------------------------------
-- Public functions (security definer, fixed search_path, strict input checks)
-- ---------------------------------------------------------------------------

-- Company card + bookable services.
create or replace function public.public_booking_info(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'company', jsonb_build_object('name', c.name, 'phone', c.phone, 'address', c.address),
    'days_ahead', s.days_ahead,
    'services', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sc.id, 'name', sc.name, 'name_ru', sc.name_ru,
        'duration_min', coalesce(sc.duration_min, 60),
        'price_cents', sc.price_cents, 'price_is_from', sc.price_is_from, 'unit', sc.unit
      ) order by sc.sort_order, sc.name)
      from public.service_catalog sc
      where sc.company_id = c.id and sc.is_active and sc.bookable
    ), '[]'::jsonb)
  )
  from public.booking_settings s
  join public.companies c on c.id = s.company_id
  where s.slug = lower(p_slug) and s.enabled
$$;

-- Free start times (HH:MI, Tallinn) for a service on a date.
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
  while m + v_duration <= 18 * 60 loop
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

-- Book. Errors are raised with a short code in the message for the page:
-- closed, invalid, consent, slot_taken, rate_limited.
create or replace function public.public_book(
  p_slug text, p_service_id uuid, p_date date, p_time text,
  p_name text, p_phone text, p_email text, p_car text, p_note text, p_consent boolean
) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  s public.booking_settings;
  sc public.service_catalog;
  v_start timestamptz;
  v_end timestamptz;
  v_phone text := btrim(coalesce(p_phone, ''));
  v_name text := btrim(coalesce(p_name, ''));
  v_email text := nullif(btrim(coalesce(p_email, '')), '');
  v_id uuid;
begin
  select * into s from public.booking_settings where slug = lower(p_slug) and enabled;
  if not found then
    raise exception 'closed';
  end if;
  if not coalesce(p_consent, false) then
    raise exception 'consent';
  end if;
  if char_length(v_name) not between 2 and 100
     or v_phone !~ '^\+?[0-9 ()-]{5,20}$'
     or (v_email is not null and (v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254))
     or char_length(coalesce(p_car, '')) > 100
     or char_length(coalesce(p_note, '')) > 500
     or p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'invalid';
  end if;

  select * into sc from public.service_catalog
  where id = p_service_id and company_id = s.company_id and is_active and bookable;
  if not found then
    raise exception 'invalid';
  end if;

  -- One booking at a time per company: no double-booking of the last slot.
  perform pg_advisory_xact_lock(hashtext('online_booking:' || s.company_id::text));

  if (select count(*) from public.appointments
      where company_id = s.company_id and source = 'online' and created_at > now() - interval '1 hour') >= 20
     or (select count(*) from public.appointments
         where company_id = s.company_id and source = 'online' and contact_phone = v_phone
           and created_at > now() - interval '1 day') >= 3 then
    raise exception 'rate_limited';
  end if;

  if not (p_time = any (public.public_booking_slots(p_slug, p_service_id, p_date))) then
    raise exception 'slot_taken';
  end if;

  v_start := (p_date + p_time::time)::timestamp at time zone 'Europe/Tallinn';
  v_end := v_start + make_interval(mins => coalesce(sc.duration_min, 60));

  insert into public.appointments (company_id, contact_name, contact_phone, contact_email, car_text,
                                   service_id, title, starts_at, ends_at, notes, source)
  values (s.company_id, v_name, v_phone, v_email, nullif(btrim(coalesce(p_car, '')), ''),
          sc.id, sc.name, v_start, v_end, nullif(btrim(coalesce(p_note, '')), ''), 'online')
  returning id into v_id;

  return jsonb_build_object('ref', upper(left(v_id::text, 8)), 'date', p_date, 'time', p_time, 'service', sc.name);
end;
$$;

revoke execute on function public.public_booking_info(text) from public;
revoke execute on function public.public_booking_slots(text, uuid, date) from public;
revoke execute on function public.public_book(text, uuid, date, text, text, text, text, text, text, boolean) from public;
grant execute on function public.public_booking_info(text) to anon, authenticated;
grant execute on function public.public_booking_slots(text, uuid, date) to anon, authenticated;
grant execute on function public.public_book(text, uuid, date, text, text, text, text, text, text, boolean) to anon, authenticated;
