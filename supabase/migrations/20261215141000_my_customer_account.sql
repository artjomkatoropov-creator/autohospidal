-- The logged-in customer's own account card (null for staff / nobody).
create or replace function public.my_customer_account()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'customer_id', c.id,
    'slug', s.slug,
    'company', co.name,
    'name', c.name,
    'email', c.email,
    'phone', c.phone,
    'language', c.language,
    'marketing_consent', c.marketing_consent
  )
  from public.customer_accounts a
  join public.customers c on c.id = a.customer_id
  join public.companies co on co.id = a.company_id
  left join public.booking_settings s on s.company_id = a.company_id
  where a.user_id = auth.uid()
$$;
revoke execute on function public.my_customer_account() from public, anon;
grant execute on function public.my_customer_account() to authenticated;
