-- Customer accounts: a customer of the workshop logs in to their own cabinet.
--
-- * A customer user NEVER gets a profiles row, so every staff RLS policy
--   (based on current_company_id()) shows them nothing.
-- * customer_accounts links the login to one customers row of one company.
-- * Self-registration always creates a NEW customers row. Old history is
--   linked only through a staff invitation (later step), never by matching
--   email alone.
-- * The cabinet reads data only through security definer functions that
--   check customer_accounts (next step).

alter table public.booking_settings
  add column accounts_enabled boolean not null default true;
grant update (accounts_enabled) on table public.booking_settings to authenticated;
grant insert (accounts_enabled) on table public.booking_settings to authenticated;

create table public.customer_accounts (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  company_id   uuid not null references public.companies (id) on delete cascade,
  customer_id  uuid not null unique,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- GDPR: staff deleting the customer also removes the account link
  foreign key (customer_id, company_id) references public.customers (id, company_id) on delete cascade
);

create index customer_accounts_company_idx on public.customer_accounts (company_id);

create trigger customer_accounts_set_updated_at
  before update on public.customer_accounts
  for each row execute function public.set_updated_at();

revoke all on table public.customer_accounts from anon, authenticated;
grant select on table public.customer_accounts to authenticated;

alter table public.customer_accounts enable row level security;

create policy "customer_accounts_select_self" on public.customer_accounts
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Staff see which customers of their company have a cabinet.
create policy "customer_accounts_select_staff" on public.customer_accounts
  for select to authenticated
  using (company_id = (select public.current_company_id()));

-- The customer behind the current login (null for staff / nobody).
create or replace function public.current_customer_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select customer_id from public.customer_accounts where user_id = auth.uid()
$$;
revoke execute on function public.current_customer_id() from public, anon;
grant execute on function public.current_customer_id() to authenticated;

-- ---------------------------------------------------------------------------
-- Public: the cabinet's front page (company card), and whether sign-up is on.
-- ---------------------------------------------------------------------------
create or replace function public.public_portal_info(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'company', jsonb_build_object('name', c.name, 'phone', c.phone, 'address', c.address, 'email', c.email),
    'accounts_enabled', s.accounts_enabled,
    'booking_enabled', s.enabled
  )
  from public.booking_settings s
  join public.companies c on c.id = s.company_id
  where s.slug = lower(p_slug)
$$;
revoke execute on function public.public_portal_info(text) from public;
grant execute on function public.public_portal_info(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Logged-in user becomes a customer of the company behind the slug.
-- ---------------------------------------------------------------------------
create or replace function public.register_customer(
  p_slug text, p_name text, p_phone text, p_language text, p_marketing boolean
) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_email text := lower(nullif(btrim(coalesce(auth.jwt() ->> 'email', '')), ''));
  v_company uuid;
  v_customer uuid;
  v_name text := btrim(coalesce(p_name, ''));
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select company_id into v_company from public.booking_settings
  where slug = lower(p_slug) and accounts_enabled;
  if v_company is null then
    raise exception 'closed';
  end if;
  if exists (select 1 from public.profiles where id = v_user) then
    raise exception 'staff account' using errcode = '42501';
  end if;
  if exists (select 1 from public.customer_accounts where user_id = v_user) then
    raise exception 'already registered' using errcode = '23505';
  end if;
  if char_length(v_name) not between 2 and 100
     or (v_phone is not null and v_phone !~ '^\+?[0-9 ()-]{5,20}$')
     or coalesce(p_language, '') not in ('et', 'ru', 'en') then
    raise exception 'invalid';
  end if;

  insert into public.customers (company_id, kind, name, phone, email, language, marketing_consent, consent_at)
  values (v_company, 'person', v_name, v_phone, v_email, p_language,
          coalesce(p_marketing, false), case when coalesce(p_marketing, false) then now() end)
  returning id into v_customer;

  insert into public.customer_accounts (user_id, company_id, customer_id)
  values (v_user, v_company, v_customer);
  return v_customer;
end;
$$;
revoke execute on function public.register_customer(text, text, text, text, boolean) from public, anon;
grant execute on function public.register_customer(text, text, text, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- A customer login can never become staff or found a company.
-- ---------------------------------------------------------------------------
create or replace function public.block_customer_as_staff()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.customer_accounts where user_id = new.id) then
    raise exception 'customer account cannot be staff' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.block_customer_as_staff() from public, anon, authenticated;

create trigger profiles_block_customer
  before insert on public.profiles
  for each row execute function public.block_customer_as_staff();
