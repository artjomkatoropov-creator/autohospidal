-- Step 10: tire hotel (seasonal tyre storage).
--
-- One row = one set of tyres of a customer. While stored it has a storage
-- place (e.g. "A-12"); one place holds one set. Returning the set keeps the
-- row as history; storing it again (next season) reuses the row.
-- All staff may view and move sets (tyres are physical work for mechanics);
-- only owner/admin delete.

create table public.tire_sets (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies (id) on delete cascade,
  customer_id   uuid not null,
  vehicle_id    uuid,
  season        text not null check (season in ('summer', 'winter_studded', 'winter_friction', 'all_season')),
  brand         text check (char_length(brand) <= 100),
  size          text check (char_length(size) <= 40),
  quantity      smallint not null default 4 check (quantity between 1 and 8),
  with_rims     boolean not null default false,
  tread_mm      numeric(3, 1) check (tread_mm between 0 and 20),
  location      text check (char_length(btrim(location)) between 1 and 20),
  status        text not null default 'stored' check (status in ('stored', 'returned')),
  stored_at     timestamptz,
  returned_at   timestamptz,
  reminded_at   timestamptz,
  notes         text check (char_length(notes) <= 1000),
  created_by    uuid default auth.uid() references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint tire_sets_stored_has_location check (status <> 'stored' or location is not null),
  foreign key (customer_id, company_id)
    references public.customers (id, company_id) on delete cascade,
  foreign key (vehicle_id, company_id)
    references public.vehicles (id, company_id) on delete set null (vehicle_id)
);

-- One set per storage place.
create unique index tire_sets_location_unique on public.tire_sets (company_id, upper(btrim(location)))
  where status = 'stored';
create index tire_sets_customer_idx on public.tire_sets (customer_id);
create index tire_sets_company_status_idx on public.tire_sets (company_id, status, season);

create trigger tire_sets_set_updated_at
  before update on public.tire_sets
  for each row execute function public.set_updated_at();

-- Same rule as bookings: the car must belong to the customer.
create trigger tire_sets_check_vehicle
  before insert or update on public.tire_sets
  for each row execute function public.appointments_check_vehicle();

-- Store / return times follow the status.
create or replace function public.tire_sets_status_times()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.location := nullif(upper(btrim(new.location)), '');
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    if new.status = 'stored' then
      new.stored_at := now();
      new.returned_at := null;
    else
      new.returned_at := now();
    end if;
  end if;
  return new;
end;
$$;

create trigger tire_sets_status_times
  before insert or update on public.tire_sets
  for each row execute function public.tire_sets_status_times();

revoke all on table public.tire_sets from anon, authenticated;
grant select, delete on table public.tire_sets to authenticated;
grant insert (company_id, customer_id, vehicle_id, season, brand, size, quantity, with_rims,
              tread_mm, location, status, notes)
  on table public.tire_sets to authenticated;
grant update (vehicle_id, season, brand, size, quantity, with_rims, tread_mm, location, status,
              reminded_at, notes)
  on table public.tire_sets to authenticated;

alter table public.tire_sets enable row level security;

create policy "tire_sets_select" on public.tire_sets
  for select to authenticated
  using (company_id = (select public.current_company_id()));

create policy "tire_sets_insert" on public.tire_sets
  for insert to authenticated
  with check (company_id = (select public.current_company_id()));

create policy "tire_sets_update" on public.tire_sets
  for update to authenticated
  using (company_id = (select public.current_company_id()))
  with check (company_id = (select public.current_company_id()));

create policy "tire_sets_delete_manager" on public.tire_sets
  for delete to authenticated
  using (company_id = (select public.current_company_id()) and (select public.is_manager()));

-- Seasonal reminder messages use the notifications log too.
alter table public.notifications drop constraint notifications_template_check;
alter table public.notifications add constraint notifications_template_check
  check (template in ('order_ready', 'tire_season'));
