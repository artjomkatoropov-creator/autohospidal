-- Staff management: invitations, roles, turning access off.
--
-- * Only the owner invites, changes roles and turns access off/on.
-- * An invitation is a one-time secret link (7 days). The database stores
--   only a SHA-256 hash of the secret, never the secret itself.
-- * The invited person must sign up / log in with the invited email.
-- * A deactivated staff member keeps their history (orders stay assigned)
--   but current_company_id() returns null for them, so RLS shows nothing.
-- * New companies can be created only while platform setting
--   "company_signup_open" is not false (dev: open; production: closed).

-- ---------------------------------------------------------------------------
-- Platform settings (not company data: no company_id; nobody reads directly)
-- ---------------------------------------------------------------------------
create table public.platform_settings (
  key         text primary key check (key in ('company_signup_open')),
  value       jsonb not null,
  updated_at  timestamptz not null default now()
);
revoke all on table public.platform_settings from anon, authenticated;
alter table public.platform_settings enable row level security;
-- No policies: only security definer functions below and the SQL console.

create or replace function public.company_signup_open()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select (value #>> '{}')::boolean from public.platform_settings where key = 'company_signup_open'), true)
$$;
revoke execute on function public.company_signup_open() from public;
grant execute on function public.company_signup_open() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Active flag on staff
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column is_active boolean not null default true,
  add column deactivated_at timestamptz;

create or replace function public.current_company_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select company_id from public.profiles where id = auth.uid() and is_active
$$;

create or replace function public.current_user_role()
returns text language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

-- A deactivated user still sees their own row (to show "access turned off").
create policy "profiles_select_self" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

-- Company creation respects the platform setting.
create or replace function public.create_company(
  p_name        text,
  p_full_name   text,
  p_reg_code    text default null,
  p_vat_number  text default null,
  p_phone       text default null,
  p_email       text default null,
  p_address     text default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user_id    uuid := auth.uid();
  v_company_id uuid;
begin
  if v_user_id is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if not public.company_signup_open() then
    raise exception 'company signup closed' using errcode = '42501';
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
-- Invitations
-- ---------------------------------------------------------------------------
create table public.staff_invitations (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references public.companies (id) on delete cascade,
  email        text not null check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  full_name    text not null check (char_length(btrim(full_name)) between 1 and 200),
  role         text not null check (role in ('admin', 'mechanic')),
  token_hash   text not null unique,
  expires_at   timestamptz not null default now() + interval '7 days',
  accepted_at  timestamptz,
  accepted_by  uuid references auth.users (id) on delete set null,
  revoked_at   timestamptz,
  created_by   uuid default auth.uid() references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index staff_invitations_company_idx on public.staff_invitations (company_id, created_at desc);

create trigger staff_invitations_set_updated_at
  before update on public.staff_invitations
  for each row execute function public.set_updated_at();

revoke all on table public.staff_invitations from anon, authenticated;
grant select (id, company_id, email, full_name, role, expires_at, accepted_at, revoked_at, created_at)
  on table public.staff_invitations to authenticated;
grant update (revoked_at) on table public.staff_invitations to authenticated;

alter table public.staff_invitations enable row level security;

create policy "staff_invitations_select_owner" on public.staff_invitations
  for select to authenticated
  using (company_id = (select public.current_company_id()) and (select public.current_user_role()) = 'owner');

create policy "staff_invitations_revoke_owner" on public.staff_invitations
  for update to authenticated
  using (company_id = (select public.current_company_id()) and (select public.current_user_role()) = 'owner')
  with check (company_id = (select public.current_company_id()) and (select public.current_user_role()) = 'owner');

create or replace function public.hash_token(p_token text)
returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(p_token, 'sha256'), 'hex')
$$;
revoke execute on function public.hash_token(text) from public, anon, authenticated;

-- Owner: create an invitation; returns the secret (shown once, put in the link).
create or replace function public.invite_staff(p_email text, p_full_name text, p_role text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  v_company uuid := public.current_company_id();
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if v_company is null or public.current_user_role() <> 'owner' then
    raise exception 'only the owner can invite staff' using errcode = '42501';
  end if;
  if p_role not in ('admin', 'mechanic') then
    raise exception 'invalid role' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.profiles p join auth.users u on u.id = p.id
    where p.company_id = v_company and lower(u.email) = v_email
  ) then
    raise exception 'already a staff member' using errcode = '23505';
  end if;

  -- A new invitation replaces an open one for the same email.
  update public.staff_invitations set revoked_at = now()
  where company_id = v_company and lower(email) = v_email and accepted_at is null and revoked_at is null;

  insert into public.staff_invitations (company_id, email, full_name, role, token_hash)
  values (v_company, v_email, btrim(p_full_name), p_role, public.hash_token(v_token));
  return v_token;
end;
$$;

-- Anyone with the link: what is this invitation? (no data without the secret)
create or replace function public.staff_invitation_info(p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'company', c.name,
    'full_name', i.full_name,
    'email', i.email,
    'role', i.role,
    'status', case
      when i.revoked_at is not null then 'revoked'
      when i.accepted_at is not null then 'used'
      when i.expires_at < now() then 'expired'
      else 'valid' end
  )
  from public.staff_invitations i
  join public.companies c on c.id = i.company_id
  where i.token_hash = public.hash_token(coalesce(p_token, ''))
$$;

-- Logged-in invited person joins the company.
create or replace function public.accept_staff_invitation(p_token text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  i public.staff_invitations;
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select * into i from public.staff_invitations
  where token_hash = public.hash_token(coalesce(p_token, '')) for update;
  if not found or i.revoked_at is not null or i.accepted_at is not null or i.expires_at < now() then
    raise exception 'invitation not valid' using errcode = 'P0002';
  end if;
  if lower(coalesce(auth.jwt() ->> 'email', '')) <> lower(i.email) then
    raise exception 'invitation is for another email' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles where id = v_user) then
    raise exception 'user already belongs to a company' using errcode = 'P0001';
  end if;

  insert into public.profiles (id, company_id, full_name, role)
  values (v_user, i.company_id, i.full_name, i.role);
  update public.staff_invitations set accepted_at = now(), accepted_by = v_user where id = i.id;
  return i.company_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Owner: list staff with login emails; change role; turn access off/on
-- ---------------------------------------------------------------------------
create or replace function public.company_staff()
returns table (id uuid, full_name text, role text, phone text, email text, is_active boolean,
               last_sign_in_at timestamptz, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.role, p.phone, u.email::text, p.is_active, u.last_sign_in_at, p.created_at
  from public.profiles p join auth.users u on u.id = p.id
  where p.company_id = public.current_company_id() and public.current_user_role() = 'owner'
  order by p.is_active desc, p.full_name
$$;

create or replace function public.update_staff_member(p_user uuid, p_role text, p_active boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_company uuid := public.current_company_id();
begin
  if v_company is null or public.current_user_role() <> 'owner' then
    raise exception 'only the owner can manage staff' using errcode = '42501';
  end if;
  if p_user = auth.uid() then
    raise exception 'you cannot change your own role or access' using errcode = '42501';
  end if;
  if p_role not in ('owner', 'admin', 'mechanic') then
    raise exception 'invalid role' using errcode = '22023';
  end if;
  update public.profiles
  set role = p_role,
      is_active = p_active,
      deactivated_at = case when p_active then null else coalesce(deactivated_at, now()) end
  where id = p_user and company_id = v_company;
  if not found then
    raise exception 'staff member not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.invite_staff(text, text, text) from public;
revoke execute on function public.staff_invitation_info(text) from public;
revoke execute on function public.accept_staff_invitation(text) from public;
revoke execute on function public.company_staff() from public;
revoke execute on function public.update_staff_member(uuid, text, boolean) from public;
grant execute on function public.invite_staff(text, text, text) to authenticated;
grant execute on function public.staff_invitation_info(text) to anon, authenticated;
grant execute on function public.accept_staff_invitation(text) to authenticated;
grant execute on function public.company_staff() to authenticated;
grant execute on function public.update_staff_member(uuid, text, boolean) to authenticated;
