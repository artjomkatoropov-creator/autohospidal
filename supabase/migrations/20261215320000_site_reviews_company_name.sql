-- Public reviews: a person is shown by first name only (GDPR), a company by its
-- name (not personal data; "Tartu" from "Tartu Ehitusmeister OÜ" made no sense).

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
    ),
    'reviews', (
      select jsonb_build_object(
        'avg', case when count(*) >= 3 then round(avg(r.workshop_rating), 1) end,
        'count', count(*),
        'items', coalesce((
          select jsonb_agg(x.item order by x.created_at desc)
          from (
            select jsonb_build_object(
              'rating', pr.workshop_rating, 'comment', pr.comment, 'created_at', pr.created_at,
              'name', case when cu.kind = 'company' then cu.name else split_part(btrim(cu.name), ' ', 1) end) as item, pr.created_at
            from public.reviews pr
            join public.customers cu on cu.id = pr.customer_id
            where pr.company_id = c.id and pr.is_public
            order by pr.created_at desc
            limit 6
          ) x
        ), '[]'::jsonb))
      from public.reviews r
      where r.company_id = c.id
    )
  )
  from public.booking_settings s
  join public.companies c on c.id = s.company_id
  where s.slug = lower(p_slug)
$$;
revoke execute on function public.public_site_info(text) from public;
grant execute on function public.public_site_info(text) to anon, authenticated;
