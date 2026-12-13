-- Step 2: companies, profiles, helper functions, RLS.
--
-- Security model:
--   * Every user belongs to exactly one company (profiles.company_id).
--   * Users only see their own company and its staff.
--   * Only the owner can edit company details.
--   * A user can edit only their own name/phone — never role or company.
--   * Company + owner profile are created together by create_company(),
--     so nobody can insert themselves into someone else's company.

-- ---------------------------------------------------------------------------
-- Shared trigger: keep updated_at current
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- companies
-- ---------------------------------------------------------------------------
create table public.companies (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 200),
  -- Estonian business registry code: 8 digits
  reg_code    text check (reg_code ~ '^[0-9]{8}$'),
  -- Estonian VAT number: EE + 9 digits
  vat_number  text check (vat_number ~ '^EE[0-9]{9}$'),
  phone       text check (char_length(phone) <= 30),
  email       text check (
                char_length(email) <= 254
                and email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
              ),
  address     text check (char_length(address) <= 300),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger companies_set_updated_at
  before update on public.companies
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- profiles (one row per staff member, id = auth.users.id)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  company_id  uuid not null references public.companies (id) on delete cascade,
  full_name   text not null check (char_length(btrim(full_name)) between 1 and 200),
  role        text not null check (role in ('owner', 'admin', 'mechanic')),
  phone       text check (char_length(phone) <= 30),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index profiles_company_id_idx on public.profiles (company_id);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Helper functions used by RLS policies.
-- security definer: they read profiles without being blocked by RLS themselves.
-- ---------------------------------------------------------------------------
create or replace function public.current_company_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select company_id from public.profiles where id = auth.uid()
$$;

-- Named current_user_role (not current_role): CURRENT_ROLE is a built-in
-- Postgres keyword, and confusing the two would silently break policies.
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = auth.uid()
$$;

-- ---------------------------------------------------------------------------
-- Onboarding: create a company and make the caller its owner (atomically).
-- ---------------------------------------------------------------------------
create or replace function public.create_company(
  p_name        text,
  p_full_name   text,
  p_reg_code    text default null,
  p_vat_number  text default null,
  p_phone       text default null,
  p_email       text default null,
  p_address     text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id    uuid := auth.uid();
  v_company_id uuid;
begin
  if v_user_id is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if exists (select 1 from public.profiles where id = v_user_id) then
    raise exception 'user already belongs to a company' using errcode = 'P0001';
  end if;

  insert into public.companies (name, reg_code, vat_number, phone, email, address)
  values (
    btrim(p_name),
    nullif(btrim(p_reg_code), ''),
    nullif(upper(btrim(p_vat_number)), ''),
    nullif(btrim(p_phone), ''),
    nullif(lower(btrim(p_email)), ''),
    nullif(btrim(p_address), '')
  )
  returning id into v_company_id;

  insert into public.profiles (id, company_id, full_name, role)
  values (v_user_id, v_company_id, btrim(p_full_name), 'owner');

  return v_company_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges. Supabase grants everything to anon/authenticated by default;
-- we take it all away and give back only what is needed.
-- ---------------------------------------------------------------------------
revoke all on table public.companies from anon, authenticated;
revoke all on table public.profiles  from anon, authenticated;

grant select on table public.companies to authenticated;
grant update (name, reg_code, vat_number, phone, email, address)
  on table public.companies to authenticated;

grant select on table public.profiles to authenticated;
-- Only these columns can ever be changed by a user; role/company_id cannot.
grant update (full_name, phone) on table public.profiles to authenticated;

revoke execute on function public.set_updated_at()      from public, anon, authenticated;
revoke execute on function public.current_company_id() from public, anon;
revoke execute on function public.current_user_role()  from public, anon;
revoke execute on function public.create_company(text, text, text, text, text, text, text)
  from public, anon;

grant execute on function public.current_company_id() to authenticated;
grant execute on function public.current_user_role()  to authenticated;
grant execute on function public.create_company(text, text, text, text, text, text, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- (select ...) wrappers let Postgres compute the value once per query.
-- ---------------------------------------------------------------------------
alter table public.companies enable row level security;
alter table public.profiles  enable row level security;

create policy "companies_select_own" on public.companies
  for select to authenticated
  using (id = (select public.current_company_id()));

create policy "companies_update_owner" on public.companies
  for update to authenticated
  using (
    id = (select public.current_company_id())
    and (select public.current_user_role()) = 'owner'
  )
  with check (
    id = (select public.current_company_id())
    and (select public.current_user_role()) = 'owner'
  );

create policy "profiles_select_own_company" on public.profiles
  for select to authenticated
  using (company_id = (select public.current_company_id()));

create policy "profiles_update_self" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- No insert/delete policies: companies and profiles are created only through
-- create_company() (and, later, an invitation function). Deletion comes later
-- together with GDPR "delete my data" flow.
