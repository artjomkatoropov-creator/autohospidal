-- Owner side of customer cabinets:
-- * customer_invitations: staff invite an EXISTING customer to the cabinet,
--   so the new login sees that customer's history. One-time link, only the
--   SHA-256 hash is stored, 14 days, and the login email must match the
--   invited email (no linking by email match alone, no guessing).
-- * company_customer_stats(): how many customers, with cabinet, new, online.

create table public.customer_invitations (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references public.companies (id) on delete cascade,
  customer_id  uuid not null,
  email        text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  token_hash   text not null unique,
  expires_at   timestamptz not null default now() + interval '14 days',
  accepted_at  timestamptz,
  accepted_by  uuid references auth.users (id) on delete set null,
  revoked_at   timestamptz,
  created_by   uuid default auth.uid() references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  foreign key (customer_id, company_id) references public.customers (id, company_id) on delete cascade
);

create index customer_invitations_customer_idx on public.customer_invitations (customer_id);

create trigger customer_invitations_set_updated_at
  before update on public.customer_invitations
  for each row execute function public.set_updated_at();

alter table public.customer_invitations enable row level security;

-- Staff managers see invitations of their company (never the hash).
revoke all on table public.customer_invitations from anon, authenticated;
grant select (id, company_id, customer_id, email, expires_at, accepted_at, revoked_at, created_at)
  on table public.customer_invitations to authenticated;
grant update (revoked_at) on table public.customer_invitations to authenticated;

create policy "customer_invitations_select_manager" on public.customer_invitations
  for select using (company_id = public.current_company_id() and public.is_manager());
create policy "customer_invitations_revoke_manager" on public.customer_invitations
  for update using (company_id = public.current_company_id() and public.is_manager())
  with check (company_id = public.current_company_id() and public.is_manager());

-- Owner/admin: create a link for one customer. Returns the secret (shown once).
create or replace function public.invite_customer(p_customer_id uuid, p_email text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  v_company uuid := public.current_company_id();
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if v_company is null or not public.is_manager() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.customers where id = p_customer_id and company_id = v_company) then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
    raise exception 'invalid';
  end if;
  if not coalesce((select accounts_enabled and slug is not null from public.booking_settings where company_id = v_company), false) then
    raise exception 'cabinets_off';
  end if;
  if exists (select 1 from public.customer_accounts where customer_id = p_customer_id) then
    raise exception 'has_account';
  end if;

  update public.customer_invitations set revoked_at = now()
  where customer_id = p_customer_id and accepted_at is null and revoked_at is null;

  insert into public.customer_invitations (company_id, customer_id, email, token_hash)
  values (v_company, p_customer_id, v_email, public.hash_token(v_token));
  return v_token;
end;
$$;

-- Anyone with the link: which company, which email (nothing without the secret).
create or replace function public.customer_invitation_info(p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'company', c.name,
    'slug', s.slug,
    'email', i.email,
    'status', case
      when i.revoked_at is not null then 'revoked'
      when i.accepted_at is not null then 'used'
      when i.expires_at < now() then 'expired'
      else 'valid' end
  )
  from public.customer_invitations i
  join public.companies c on c.id = i.company_id
  left join public.booking_settings s on s.company_id = i.company_id
  where i.token_hash = public.hash_token(coalesce(p_token, ''))
$$;

-- Logged-in invited person becomes the login of that customer.
create or replace function public.accept_customer_invitation(p_token text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  i public.customer_invitations;
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select * into i from public.customer_invitations
  where token_hash = public.hash_token(coalesce(p_token, '')) for update;
  if not found or i.revoked_at is not null or i.accepted_at is not null or i.expires_at < now() then
    raise exception 'invitation not valid' using errcode = 'P0002';
  end if;
  if lower(coalesce(auth.jwt() ->> 'email', '')) <> lower(i.email) then
    raise exception 'other_email' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles where id = v_user) then
    raise exception 'staff account' using errcode = '42501';
  end if;
  if exists (select 1 from public.customer_accounts where user_id = v_user or customer_id = i.customer_id) then
    raise exception 'already registered' using errcode = '23505';
  end if;

  insert into public.customer_accounts (user_id, company_id, customer_id)
  values (v_user, i.company_id, i.customer_id);
  -- The confirmed login email becomes the customer's email if none was known.
  update public.customers set email = coalesce(email, i.email) where id = i.customer_id;
  update public.customer_invitations set accepted_at = now(), accepted_by = v_user where id = i.id;
  return (select slug from public.booking_settings where company_id = i.company_id);
end;
$$;

-- Owner/admin: customer numbers for a period (Tallinn days, inclusive).
create or replace function public.company_customer_stats(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_company uuid := public.current_company_id();
  v_from timestamptz := (p_from::timestamp at time zone 'Europe/Tallinn');
  v_to timestamptz := ((p_to + 1)::timestamp at time zone 'Europe/Tallinn');
begin
  if v_company is null or not public.is_manager() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'invalid period' using errcode = '22023';
  end if;
  return jsonb_build_object(
    'total', (select count(*) from public.customers where company_id = v_company),
    'with_cabinet', (select count(*) from public.customer_accounts where company_id = v_company),
    'new', (select count(*) from public.customers where company_id = v_company and created_at >= v_from and created_at < v_to),
    'new_cabinets', (select count(*) from public.customer_accounts where company_id = v_company and created_at >= v_from and created_at < v_to),
    'online_bookings', (select count(*) from public.appointments where company_id = v_company and source = 'online'
                          and created_at >= v_from and created_at < v_to),
    'cabinet_bookings', (select count(*) from public.appointments where company_id = v_company and source = 'online'
                           and customer_id is not null and created_at >= v_from and created_at < v_to)
  );
end;
$$;

revoke execute on function public.invite_customer(uuid, text) from public, anon;
revoke execute on function public.customer_invitation_info(text) from public;
revoke execute on function public.accept_customer_invitation(text) from public, anon;
revoke execute on function public.company_customer_stats(date, date) from public, anon;
grant execute on function public.invite_customer(uuid, text) to authenticated;
grant execute on function public.customer_invitation_info(text) to anon, authenticated;
grant execute on function public.accept_customer_invitation(text) to authenticated;
grant execute on function public.company_customer_stats(date, date) to authenticated;
