-- Step 4: service catalog (the company's price list).
--
-- Prices are stored WITH VAT, exactly as on the company's price list
-- (Autohospidal lists prices incl. 24% VAT). Net price is calculated.
--
-- Access: everyone in the company can read (mechanics add services to
-- work orders); only owner/admin can add or change. No delete: items are
-- hidden with is_active = false so old work orders stay understandable.

create table public.service_catalog (
  id                uuid primary key default gen_random_uuid(),
  company_id        uuid not null references public.companies (id) on delete cascade,
  name              text not null check (char_length(btrim(name)) between 1 and 200),
  name_ru           text check (char_length(name_ru) <= 200),
  description       text check (char_length(description) <= 1000),
  description_ru    text check (char_length(description_ru) <= 1000),
  category          text not null default 'other' check (category in (
                      'repair', 'diagnostics', 'tires', 'storage',
                      'roadside', 'rental', 'materials', 'other')),
  unit              text not null default 'piece' check (unit in (
                      'piece', 'hour', 'set', 'day', 'km')),
  -- Price incl. VAT, in cents (5200 = 52.00 €)
  price_cents       integer not null check (price_cents between 0 and 100000000),
  vat_rate          numeric(5, 2) not null default 24 check (vat_rate between 0 and 100),
  -- "from 45 €": final price may be higher
  price_is_from     boolean not null default false,
  -- e.g. towing outside Tartu: 0.90 €/km but at least 35 €
  min_charge_cents  integer check (min_charge_cents between 0 and 100000000),
  duration_min      integer check (duration_min between 1 and 1440),
  is_active         boolean not null default true,
  sort_order        integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index service_catalog_company_idx
  on public.service_catalog (company_id, is_active, sort_order);

create trigger service_catalog_set_updated_at
  before update on public.service_catalog
  for each row execute function public.set_updated_at();

-- Privileges: no anon access, no delete, company_id/id/timestamps not editable.
revoke all on table public.service_catalog from anon, authenticated;
grant select, insert on table public.service_catalog to authenticated;
grant update (
  name, name_ru, description, description_ru, category, unit, price_cents,
  vat_rate, price_is_from, min_charge_cents, duration_min, is_active, sort_order
) on table public.service_catalog to authenticated;

alter table public.service_catalog enable row level security;

create policy "service_catalog_select_own_company" on public.service_catalog
  for select to authenticated
  using (company_id = (select public.current_company_id()));

create policy "service_catalog_insert_manager" on public.service_catalog
  for insert to authenticated
  with check (
    company_id = (select public.current_company_id())
    and (select public.current_user_role()) in ('owner', 'admin')
  );

create policy "service_catalog_update_manager" on public.service_catalog
  for update to authenticated
  using (
    company_id = (select public.current_company_id())
    and (select public.current_user_role()) in ('owner', 'admin')
  )
  with check (
    company_id = (select public.current_company_id())
    and (select public.current_user_role()) in ('owner', 'admin')
  );
