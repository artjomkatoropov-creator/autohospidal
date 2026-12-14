-- Cabinet pages offer "book without registration" only when guests may book.
create or replace function public.public_portal_info(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'company', jsonb_build_object('name', c.name, 'phone', c.phone, 'address', c.address, 'email', c.email),
    'accounts_enabled', s.accounts_enabled,
    'booking_enabled', s.enabled,
    'guest_booking', s.enabled and not (s.require_account and s.accounts_enabled)
  )
  from public.booking_settings s
  join public.companies c on c.id = s.company_id
  where s.slug = lower(p_slug)
$$;
