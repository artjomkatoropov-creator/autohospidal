-- Booking cards need the category (tire storage is priced per season, not per visit).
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
        'description', sc.description, 'description_ru', sc.description_ru, 'category', sc.category,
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

