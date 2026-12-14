-- Booking through the customer cabinet.
-- * booking_settings.require_account: only registered customers may book
--   online (default off: guests can book as before).
-- * book_as_customer(): a logged-in customer books without retyping their
--   name and phone; the booking is linked to their customer record and car.

alter table public.booking_settings
  add column require_account boolean not null default false;

grant insert (require_account) on table public.booking_settings to authenticated;
grant update (require_account) on table public.booking_settings to authenticated;

-- Page needs to know whether guests may book and whether cabinets exist.
create or replace function public.public_booking_info(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'company', jsonb_build_object('name', c.name, 'phone', c.phone, 'address', c.address),
    'days_ahead', s.days_ahead,
    'accounts_enabled', s.accounts_enabled,
    'require_account', s.require_account and s.accounts_enabled,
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

-- Guest booking: refused when the company accepts registered customers only.
-- Body is the original public_book with one extra check.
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
  if s.require_account and s.accounts_enabled then
    raise exception 'account_required';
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

-- Logged-in customer books. Name, phone and email come from the customer
-- record (consent was given at registration). Car: one of their own cars
-- or free text. Errors: closed, not_customer, invalid, slot_taken, rate_limited.
create or replace function public.book_as_customer(
  p_slug text, p_service_id uuid, p_date date, p_time text,
  p_vehicle_id uuid default null, p_car text default null, p_note text default null
) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  s public.booking_settings;
  sc public.service_catalog;
  c public.customers;
  v_start timestamptz;
  v_end timestamptz;
  v_id uuid;
begin
  select * into s from public.booking_settings where slug = lower(p_slug) and enabled;
  if not found then
    raise exception 'closed';
  end if;
  select * into c from public.customers
  where id = public.current_customer_id() and company_id = s.company_id;
  if not found then
    raise exception 'not_customer' using errcode = '42501';
  end if;
  if (p_vehicle_id is not null and not exists (
        select 1 from public.vehicles where id = p_vehicle_id and customer_id = c.id))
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

  perform pg_advisory_xact_lock(hashtext('online_booking:' || s.company_id::text));

  if (select count(*) from public.appointments
      where company_id = s.company_id and source = 'online' and created_at > now() - interval '1 hour') >= 20
     or (select count(*) from public.appointments
         where customer_id = c.id and source = 'online' and created_at > now() - interval '1 day') >= 3 then
    raise exception 'rate_limited';
  end if;

  if not (p_time = any (public.public_booking_slots(p_slug, p_service_id, p_date))) then
    raise exception 'slot_taken';
  end if;

  v_start := (p_date + p_time::time)::timestamp at time zone 'Europe/Tallinn';
  v_end := v_start + make_interval(mins => coalesce(sc.duration_min, 60));

  insert into public.appointments (company_id, customer_id, vehicle_id, contact_phone, contact_email, car_text,
                                   service_id, title, starts_at, ends_at, notes, source)
  values (s.company_id, c.id, p_vehicle_id, c.phone, c.email,
          case when p_vehicle_id is null then nullif(btrim(coalesce(p_car, '')), '') end,
          sc.id, sc.name, v_start, v_end, nullif(btrim(coalesce(p_note, '')), ''), 'online')
  returning id into v_id;

  return jsonb_build_object('ref', upper(left(v_id::text, 8)), 'date', p_date, 'time', p_time, 'service', sc.name);
end;
$$;

revoke execute on function public.book_as_customer(text, uuid, date, text, uuid, text, text) from public, anon;
grant execute on function public.book_as_customer(text, uuid, date, text, uuid, text, text) to authenticated;
