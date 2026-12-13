-- Step 5: customers and their vehicles.
--
-- Access: everyone in the company can read (a mechanic looks up a car by
-- plate in the workshop); only owner/admin add, change or delete.
-- Deleting a customer deletes their vehicles (GDPR right to erasure).
-- Personal data kept to a minimum: name, phone, email, notes.

-- ---------------------------------------------------------------------------
-- customers
-- ---------------------------------------------------------------------------
create table public.customers (
  id                 uuid primary key default gen_random_uuid(),
  company_id         uuid not null references public.companies (id) on delete cascade,
  -- private person or a firm (firms need a reg code on invoices)
  kind               text not null default 'person' check (kind in ('person', 'company')),
  name               text not null check (char_length(btrim(name)) between 1 and 200),
  reg_code           text check (char_length(reg_code) <= 20),
  phone              text check (phone ~ '^\+?[0-9 ()-]{5,20}$'),
  email              text check (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  -- language for messages to the customer ("car is ready" etc.)
  language           text not null default 'et' check (language in ('et', 'ru', 'en')),
  -- GDPR: consent to reminders (tyre season, maintenance). Off by default.
  marketing_consent  boolean not null default false,
  consent_at         timestamptz,
  notes              text check (char_length(notes) <= 2000),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  -- lets vehicles reference (id, company_id) so a car can't point to
  -- another company's customer
  unique (id, company_id)
);

create index customers_company_name_idx on public.customers (company_id, name);

create trigger customers_set_updated_at
  before update on public.customers
  for each row execute function public.set_updated_at();

-- Remember when consent was given; clear the date when consent is withdrawn.
create or replace function public.customers_track_consent()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.marketing_consent and (tg_op = 'INSERT' or not old.marketing_consent) then
    new.consent_at := now();
  elsif not new.marketing_consent then
    new.consent_at := null;
  end if;
  return new;
end;
$$;

create trigger customers_track_consent
  before insert or update on public.customers
  for each row execute function public.customers_track_consent();

-- ---------------------------------------------------------------------------
-- vehicles
-- ---------------------------------------------------------------------------
create table public.vehicles (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references public.companies (id) on delete cascade,
  customer_id  uuid not null,
  -- stored normalized: "123 abc" -> "123ABC" (see trigger below)
  plate        text not null check (plate ~ '^[A-Z0-9]{1,12}$'),
  make         text check (char_length(make) <= 60),
  model        text check (char_length(model) <= 60),
  year         integer check (year between 1900 and 2100),
  -- 17 characters, letters I, O, Q are never used in a VIN
  vin          text check (vin ~ '^[A-HJ-NPR-Z0-9]{17}$'),
  mileage_km   integer check (mileage_km between 0 and 5000000),
  notes        text check (char_length(notes) <= 2000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  foreign key (customer_id, company_id)
    references public.customers (id, company_id) on delete cascade,
  -- one plate only once per company
  unique (company_id, plate)
);

create index vehicles_customer_idx on public.vehicles (customer_id);

create trigger vehicles_set_updated_at
  before update on public.vehicles
  for each row execute function public.set_updated_at();

create or replace function public.vehicles_normalize()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.plate := upper(regexp_replace(new.plate, '[\s-]', '', 'g'));
  new.vin := nullif(upper(regexp_replace(new.vin, '\s', '', 'g')), '');
  return new;
end;
$$;

create trigger vehicles_normalize
  before insert or update on public.vehicles
  for each row execute function public.vehicles_normalize();

-- ---------------------------------------------------------------------------
-- Privileges: no anon access; id, company_id and timestamps not editable.
-- ---------------------------------------------------------------------------
revoke all on table public.customers from anon, authenticated;
grant select, insert, delete on table public.customers to authenticated;
grant update (kind, name, reg_code, phone, email, language, marketing_consent, notes)
  on table public.customers to authenticated;

revoke all on table public.vehicles from anon, authenticated;
grant select, insert, delete on table public.vehicles to authenticated;
grant update (customer_id, plate, make, model, year, vin, mileage_km, notes)
  on table public.vehicles to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.customers enable row level security;
alter table public.vehicles enable row level security;

create policy "customers_select_own_company" on public.customers
  for select to authenticated
  using (company_id = (select public.current_company_id()));

create policy "customers_insert_manager" on public.customers
  for insert to authenticated
  with check (
    company_id = (select public.current_company_id())
    and (select public.current_user_role()) in ('owner', 'admin')
  );

create policy "customers_update_manager" on public.customers
  for update to authenticated
  using (
    company_id = (select public.current_company_id())
    and (select public.current_user_role()) in ('owner', 'admin')
  )
  with check (
    company_id = (select public.current_company_id())
    and (select public.current_user_role()) in ('owner', 'admin')
  );

create policy "customers_delete_manager" on public.customers
  for delete to authenticated
  using (
    company_id = (select public.current_company_id())
    and (select public.current_user_role()) in ('owner', 'admin')
  );

create policy "vehicles_select_own_company" on public.vehicles
  for select to authenticated
  using (company_id = (select public.current_company_id()));

create policy "vehicles_insert_manager" on public.vehicles
  for insert to authenticated
  with check (
    company_id = (select public.current_company_id())
    and (select public.current_user_role()) in ('owner', 'admin')
  );

create policy "vehicles_update_manager" on public.vehicles
  for update to authenticated
  using (
    company_id = (select public.current_company_id())
    and (select public.current_user_role()) in ('owner', 'admin')
  )
  with check (
    company_id = (select public.current_company_id())
    and (select public.current_user_role()) in ('owner', 'admin')
  );

create policy "vehicles_delete_manager" on public.vehicles
  for delete to authenticated
  using (
    company_id = (select public.current_company_id())
    and (select public.current_user_role()) in ('owner', 'admin')
  );
