-- Public home page of the service (/c/<slug>): everything a visitor may see,
-- the same things the company's own website shows. No customer data.
-- * company contacts and which online features are on
-- * the active price list (without internal materials)
-- * rental: number of cars and the lowest prices / deposit
create or replace function public.public_site_info(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'company', jsonb_build_object('name', c.name, 'phone', c.phone, 'address', c.address, 'email', c.email),
    'accounts_enabled', s.accounts_enabled,
    'booking_enabled', s.enabled,
    'services', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sc.id, 'name', sc.name, 'name_ru', sc.name_ru,
        'description', sc.description, 'description_ru', sc.description_ru,
        'category', sc.category, 'unit', sc.unit,
        'price_cents', sc.price_cents, 'price_is_from', sc.price_is_from,
        'min_charge_cents', sc.min_charge_cents,
        'bookable', s.enabled and sc.bookable
      ) order by sc.sort_order, sc.name)
      from public.service_catalog sc
      where sc.company_id = c.id and sc.is_active and sc.category not in ('materials', 'other')
    ), '[]'::jsonb),
    'rental', (
      select jsonb_build_object(
        'cars', count(*),
        'daily_price_cents', min(f.daily_price_cents),
        'replacement_price_cents', min(f.replacement_price_cents),
        'deposit_cents', min(f.deposit_cents))
      from public.fleet_cars f
      where f.company_id = c.id and f.is_active
    )
  )
  from public.booking_settings s
  join public.companies c on c.id = s.company_id
  where s.slug = lower(p_slug)
$$;

revoke execute on function public.public_site_info(text) from public;
grant execute on function public.public_site_info(text) to anon, authenticated;
