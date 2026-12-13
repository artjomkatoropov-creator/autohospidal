-- Step 11: car rental and replacement cars.
--
-- fleet_cars: the company's own cars for rent (Autohospidal: Audi A4 Avant,
-- Ford Tourneo; 25 €/day, deposit 200 €; replacement car 30 €/day).
-- rentals: who has which car when. A car can't be booked twice for the same
-- time (exclusion constraint). Rental conditions (driver 21+, licence 2+
-- years) are confirmed with a checkbox; we do NOT store birth dates or
-- licence numbers (GDPR: minimum data).
-- Owner/admin only.

create table public.fleet_cars (
  id                       uuid primary key default gen_random_uuid(),
  company_id               uuid not null references public.companies (id) on delete cascade,
  plate                    text check (plate ~ '^[A-Z0-9]{1,10}$'),
  make                     text not null check (char_length(btrim(make)) between 1 and 60),
  model                    text check (char_length(model) <= 60),
  year                     smallint check (year between 1950 and 2100),
  description              text check (char_length(description) <= 300),
  daily_price_cents        integer not null default 2500 check (daily_price_cents between 0 and 1000000),
  replacement_price_cents  integer not null default 3000 check (replacement_price_cents between 0 and 1000000),
  deposit_cents            integer not null default 20000 check (deposit_cents between 0 and 1000000),
  is_active                boolean not null default true,
  sort_order               integer not null default 0,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  unique (id, company_id)
);

create unique index fleet_cars_plate_unique on public.fleet_cars (company_id, plate) where plate is not null;

create trigger fleet_cars_set_updated_at
  before update on public.fleet_cars
  for each row execute function public.set_updated_at();

create table public.rentals (
  id                    uuid primary key default gen_random_uuid(),
  company_id            uuid not null references public.companies (id) on delete cascade,
  car_id                uuid not null,
  customer_id           uuid,
  work_order_id         uuid,
  kind                  text not null default 'rental' check (kind in ('rental', 'replacement')),
  status                text not null default 'booked' check (status in ('booked', 'active', 'returned', 'cancelled')),
  starts_at             timestamptz not null,
  ends_at               timestamptz not null,
  handed_over_at        timestamptz,
  returned_at           timestamptz,
  daily_price_cents     integer not null check (daily_price_cents between 0 and 1000000),
  days                  integer not null default 1,
  total_cents           integer not null default 0,
  deposit_cents         integer not null default 0 check (deposit_cents between 0 and 1000000),
  deposit_status        text not null default 'none' check (deposit_status in ('none', 'held', 'returned', 'kept')),
  conditions_confirmed  boolean not null default false,
  mileage_out           integer check (mileage_out between 0 and 2000000),
  mileage_in            integer check (mileage_in between 0 and 2000000),
  notes                 text check (char_length(notes) <= 2000),
  created_by            uuid default auth.uid() references auth.users (id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  check (ends_at > starts_at),
  check (ends_at - starts_at <= interval '366 days'),
  check (mileage_in is null or mileage_out is null or mileage_in >= mileage_out),
  foreign key (car_id, company_id) references public.fleet_cars (id, company_id) on delete restrict,
  foreign key (customer_id, company_id)
    references public.customers (id, company_id) on delete set null (customer_id),
  foreign key (work_order_id, company_id)
    references public.work_orders (id, company_id) on delete set null (work_order_id),
  -- One car, one renter at a time.
  constraint rentals_no_overlap exclude using gist (
    car_id with =, tstzrange(starts_at, ends_at) with &&
  ) where (status in ('booked', 'active'))
);

create index rentals_company_time_idx on public.rentals (company_id, starts_at);
create index rentals_customer_idx on public.rentals (customer_id);
create index rentals_order_idx on public.rentals (work_order_id);

create trigger rentals_set_updated_at
  before update on public.rentals
  for each row execute function public.set_updated_at();

-- Rules: customer needed when booking, conditions before handing over a
-- rental car, times follow the status, price = days × daily price.
create or replace function public.rentals_before_write()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_end timestamptz;
begin
  if tg_op = 'INSERT' and new.customer_id is null then
    raise exception 'rental needs a customer' using errcode = '23514';
  end if;
  if new.status = 'active' and new.kind = 'rental' and not new.conditions_confirmed then
    raise exception 'rental conditions not confirmed' using errcode = '23514';
  end if;
  if new.work_order_id is not null and new.customer_id is not null and not exists (
    select 1 from public.work_orders where id = new.work_order_id and customer_id = new.customer_id
  ) then
    raise exception 'order belongs to another customer' using errcode = '23514';
  end if;

  if tg_op = 'INSERT' or new.status is distinct from old.status then
    if new.status = 'active' then
      new.handed_over_at := coalesce(new.handed_over_at, now());
      new.deposit_status := case when new.deposit_cents > 0 then 'held' else 'none' end;
    elsif new.status = 'returned' then
      new.returned_at := now();
      new.handed_over_at := coalesce(new.handed_over_at, new.starts_at);
    elsif new.status in ('booked', 'cancelled') then
      new.handed_over_at := null;
      new.returned_at := null;
    end if;
  end if;
  if new.deposit_cents = 0 then
    new.deposit_status := 'none';
  end if;

  -- Late return counts the extra days.
  v_end := case when new.status = 'returned' then greatest(new.ends_at, new.returned_at) else new.ends_at end;
  new.days := greatest(1, ceil(extract(epoch from (v_end - new.starts_at)) / 86400)::integer);
  new.total_cents := new.days * new.daily_price_cents;
  return new;
end;
$$;

create trigger rentals_before_write
  before insert or update on public.rentals
  for each row execute function public.rentals_before_write();

-- ---------------------------------------------------------------------------
-- Privileges and RLS (owner/admin only)
-- ---------------------------------------------------------------------------
revoke all on table public.fleet_cars from anon, authenticated;
grant select, delete on table public.fleet_cars to authenticated;
grant insert (company_id, plate, make, model, year, description, daily_price_cents,
              replacement_price_cents, deposit_cents, is_active, sort_order)
  on table public.fleet_cars to authenticated;
grant update (plate, make, model, year, description, daily_price_cents,
              replacement_price_cents, deposit_cents, is_active, sort_order)
  on table public.fleet_cars to authenticated;

revoke all on table public.rentals from anon, authenticated;
grant select, delete on table public.rentals to authenticated;
grant insert (company_id, car_id, customer_id, work_order_id, kind, status, starts_at, ends_at,
              daily_price_cents, deposit_cents, conditions_confirmed, mileage_out, notes)
  on table public.rentals to authenticated;
grant update (car_id, work_order_id, kind, status, starts_at, ends_at, daily_price_cents,
              deposit_cents, deposit_status, conditions_confirmed, mileage_out, mileage_in, notes)
  on table public.rentals to authenticated;

alter table public.fleet_cars enable row level security;
alter table public.rentals enable row level security;

create policy "fleet_cars_manager" on public.fleet_cars
  for all to authenticated
  using (company_id = (select public.current_company_id()) and (select public.is_manager()))
  with check (company_id = (select public.current_company_id()) and (select public.is_manager()));

create policy "rentals_manager" on public.rentals
  for all to authenticated
  using (company_id = (select public.current_company_id()) and (select public.is_manager()))
  with check (company_id = (select public.current_company_id()) and (select public.is_manager()));
