-- Step 6: work orders (töökäsk / заказ-наряд) and their lines.
--
-- Access:
--   * owner/admin see and manage all orders of the company;
--   * a mechanic sees only orders assigned to them, can change status,
--     notes, mileage and lines, but not customer, car or assignee;
--   * an order can be deleted only while it is still "accepted".
-- Totals are calculated by the database from the lines (cannot be faked).
-- Deleting a customer (GDPR) keeps their orders but removes the link to
-- the customer and the car: the order keeps only "Toyota Avensis 2012".

-- Helpers for composite foreign keys (row must belong to the same company).
alter table public.profiles add constraint profiles_id_company_key unique (id, company_id);
alter table public.vehicles add constraint vehicles_id_company_key unique (id, company_id);

-- ---------------------------------------------------------------------------
-- work_orders
-- ---------------------------------------------------------------------------
create table public.work_orders (
  id                 uuid primary key default gen_random_uuid(),
  company_id         uuid not null references public.companies (id) on delete cascade,
  -- shown as 2026-0001; set by trigger, numbering restarts every year
  number_year        integer not null,
  number             integer not null,
  customer_id        uuid,
  vehicle_id         uuid,
  -- snapshot of the car (no plate: personal data), kept after GDPR delete
  vehicle_label      text check (char_length(vehicle_label) <= 200),
  assigned_to        uuid,
  status             text not null default 'accepted' check (status in (
                       'accepted', 'in_progress', 'waiting_parts', 'ready', 'delivered')),
  status_changed_at  timestamptz not null default now(),
  delivered_at       timestamptz,
  mileage_km         integer check (mileage_km between 0 and 5000000),
  -- what the customer says is wrong
  complaint          text check (char_length(complaint) <= 2000),
  notes              text check (char_length(notes) <= 4000),
  -- customer wants removed parts back (otherwise the workshop disposes of them)
  return_old_parts   boolean not null default false,
  total_net_cents    integer not null default 0,
  total_vat_cents    integer not null default 0,
  total_gross_cents  integer not null default 0,
  created_by         uuid default auth.uid() references auth.users (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (id, company_id),
  unique (company_id, number_year, number),
  foreign key (customer_id, company_id)
    references public.customers (id, company_id) on delete set null (customer_id),
  foreign key (vehicle_id, company_id)
    references public.vehicles (id, company_id) on delete set null (vehicle_id),
  foreign key (assigned_to, company_id)
    references public.profiles (id, company_id) on delete set null (assigned_to)
);

create index work_orders_company_status_idx on public.work_orders (company_id, status, created_at desc);
create index work_orders_customer_idx on public.work_orders (customer_id);
create index work_orders_vehicle_idx on public.work_orders (vehicle_id);
create index work_orders_assigned_idx on public.work_orders (assigned_to);

create trigger work_orders_set_updated_at
  before update on public.work_orders
  for each row execute function public.set_updated_at();

-- Number, car snapshot, checks and status times.
-- security definer: needs to see all orders of the company for numbering.
create or replace function public.work_orders_before_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_vehicle public.vehicles;
begin
  if tg_op = 'INSERT' then
    new.number_year := extract(year from now() at time zone 'Europe/Tallinn')::integer;
    -- one numbering at a time per company
    perform pg_advisory_xact_lock(hashtext('work_orders:' || new.company_id::text));
    select coalesce(max(number), 0) + 1 into new.number
    from public.work_orders
    where company_id = new.company_id and number_year = new.number_year;
    new.total_net_cents := 0;
    new.total_vat_cents := 0;
    new.total_gross_cents := 0;
    new.status_changed_at := now();
    new.delivered_at := case when new.status = 'delivered' then now() end;
  else
    -- A mechanic may only work on the order, not re-route it.
    if (select public.current_user_role()) = 'mechanic' and (
         new.customer_id is distinct from old.customer_id
      or new.vehicle_id is distinct from old.vehicle_id
      or new.assigned_to is distinct from old.assigned_to
      or new.complaint is distinct from old.complaint
      or new.return_old_parts is distinct from old.return_old_parts
    ) then
      raise exception 'mechanic cannot change customer, car, assignee or complaint'
        using errcode = '42501';
    end if;
    if new.status is distinct from old.status then
      new.status_changed_at := now();
      new.delivered_at := case when new.status = 'delivered' then now() end;
    end if;
  end if;

  -- The car must belong to the chosen customer. Skipped when the customer
  -- link is being cleared (GDPR delete), so the car snapshot stays.
  if new.vehicle_id is not null and new.customer_id is not null
     and (tg_op = 'INSERT' or new.vehicle_id is distinct from old.vehicle_id
          or new.customer_id is distinct from old.customer_id) then
    select * into v_vehicle from public.vehicles where id = new.vehicle_id;
    if found then
      if v_vehicle.customer_id <> new.customer_id then
        raise exception 'vehicle does not belong to customer' using errcode = '23514';
      end if;
      new.vehicle_label := nullif(concat_ws(' ', v_vehicle.make, v_vehicle.model, v_vehicle.year::text), '');
    end if;
  end if;
  return new;
end;
$$;

create trigger work_orders_before_write
  before insert or update on public.work_orders
  for each row execute function public.work_orders_before_write();

-- Mileage at intake also updates the car card (never goes down).
create or replace function public.work_orders_update_vehicle_mileage()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.vehicle_id is not null and new.mileage_km is not null then
    update public.vehicles
    set mileage_km = new.mileage_km
    where id = new.vehicle_id and company_id = new.company_id
      and (mileage_km is null or mileage_km < new.mileage_km);
  end if;
  return null;
end;
$$;

create trigger work_orders_update_vehicle_mileage
  after insert or update of mileage_km, vehicle_id on public.work_orders
  for each row execute function public.work_orders_update_vehicle_mileage();

-- ---------------------------------------------------------------------------
-- work_order_items (services and parts)
-- ---------------------------------------------------------------------------
create table public.work_order_items (
  id                uuid primary key default gen_random_uuid(),
  company_id        uuid not null references public.companies (id) on delete cascade,
  work_order_id     uuid not null,
  type              text not null check (type in ('service', 'part')),
  catalog_item_id   uuid references public.service_catalog (id) on delete set null,
  name              text not null check (char_length(btrim(name)) between 1 and 200),
  unit              text not null default 'piece' check (unit in ('piece', 'hour', 'set', 'day', 'km')),
  quantity          numeric(10, 2) not null check (quantity > 0 and quantity <= 10000),
  -- price per unit incl. VAT, in cents (as in the price list)
  unit_price_cents  integer not null check (unit_price_cents between 0 and 100000000),
  vat_rate          numeric(5, 2) not null default 24 check (vat_rate between 0 and 100),
  sort_order        integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  foreign key (work_order_id, company_id)
    references public.work_orders (id, company_id) on delete cascade
);

create index work_order_items_order_idx on public.work_order_items (work_order_id, sort_order);

create trigger work_order_items_set_updated_at
  before update on public.work_order_items
  for each row execute function public.set_updated_at();

-- Totals: gross summed per VAT rate, net = gross / (1 + rate), VAT = difference.
create or replace function public.work_orders_recalculate(p_order_id uuid)
returns void language sql security definer set search_path = '' as $$
  with by_rate as (
    select vat_rate, sum(round(quantity * unit_price_cents)) as gross
    from public.work_order_items
    where work_order_id = p_order_id
    group by vat_rate
  ), totals as (
    select coalesce(sum(gross), 0)::integer as gross,
           coalesce(sum(round(gross / (1 + vat_rate / 100))), 0)::integer as net
    from by_rate
  )
  update public.work_orders o
  set total_gross_cents = t.gross,
      total_net_cents = t.net,
      total_vat_cents = t.gross - t.net
  from totals t
  where o.id = p_order_id;
$$;

revoke execute on function public.work_orders_recalculate(uuid) from public, anon, authenticated;

create or replace function public.work_order_items_after_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform public.work_orders_recalculate(old.work_order_id);
  end if;
  if tg_op in ('INSERT', 'UPDATE') and (tg_op = 'INSERT' or new.work_order_id <> old.work_order_id) then
    perform public.work_orders_recalculate(new.work_order_id);
  end if;
  return null;
end;
$$;

create trigger work_order_items_after_change
  after insert or update or delete on public.work_order_items
  for each row execute function public.work_order_items_after_change();

-- ---------------------------------------------------------------------------
-- Access helpers used by RLS
-- ---------------------------------------------------------------------------
create or replace function public.is_manager()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select role in ('owner', 'admin') from public.profiles where id = auth.uid()), false)
$$;

-- Lines can be changed while the order is not delivered, by a manager or
-- by the mechanic assigned to the order.
create or replace function public.can_edit_work_order(p_order_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.work_orders o
    where o.id = p_order_id
      and o.company_id = public.current_company_id()
      and o.status <> 'delivered'
      and (public.is_manager() or o.assigned_to = auth.uid())
  )
$$;

create or replace function public.can_view_work_order(p_order_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.work_orders o
    where o.id = p_order_id
      and o.company_id = public.current_company_id()
      and (public.is_manager() or o.assigned_to = auth.uid())
  )
$$;

revoke execute on function public.is_manager() from public, anon;
revoke execute on function public.can_edit_work_order(uuid) from public, anon;
revoke execute on function public.can_view_work_order(uuid) from public, anon;
grant execute on function public.is_manager() to authenticated;
grant execute on function public.can_edit_work_order(uuid) to authenticated;
grant execute on function public.can_view_work_order(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Privileges: number and totals are never written by users.
-- ---------------------------------------------------------------------------
revoke all on table public.work_orders from anon, authenticated;
grant select, delete on table public.work_orders to authenticated;
grant insert (company_id, customer_id, vehicle_id, assigned_to, status, mileage_km,
              complaint, notes, return_old_parts)
  on table public.work_orders to authenticated;
grant update (customer_id, vehicle_id, assigned_to, status, mileage_km,
              complaint, notes, return_old_parts)
  on table public.work_orders to authenticated;

revoke all on table public.work_order_items from anon, authenticated;
grant select, delete on table public.work_order_items to authenticated;
grant insert (company_id, work_order_id, type, catalog_item_id, name, unit, quantity,
              unit_price_cents, vat_rate, sort_order)
  on table public.work_order_items to authenticated;
grant update (type, catalog_item_id, name, unit, quantity, unit_price_cents, vat_rate, sort_order)
  on table public.work_order_items to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.work_orders enable row level security;
alter table public.work_order_items enable row level security;

create policy "work_orders_select" on public.work_orders
  for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and ((select public.is_manager()) or assigned_to = (select auth.uid()))
  );

create policy "work_orders_insert_manager" on public.work_orders
  for insert to authenticated
  with check (
    company_id = (select public.current_company_id())
    and (select public.is_manager())
  );

create policy "work_orders_update" on public.work_orders
  for update to authenticated
  using (
    company_id = (select public.current_company_id())
    and ((select public.is_manager()) or assigned_to = (select auth.uid()))
  )
  with check (
    company_id = (select public.current_company_id())
    and ((select public.is_manager()) or assigned_to = (select auth.uid()))
  );

create policy "work_orders_delete_manager" on public.work_orders
  for delete to authenticated
  using (
    company_id = (select public.current_company_id())
    and (select public.is_manager())
    and status = 'accepted'
  );

create policy "work_order_items_select" on public.work_order_items
  for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.can_view_work_order(work_order_id)
  );

create policy "work_order_items_insert" on public.work_order_items
  for insert to authenticated
  with check (
    company_id = (select public.current_company_id())
    and public.can_edit_work_order(work_order_id)
  );

create policy "work_order_items_update" on public.work_order_items
  for update to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.can_edit_work_order(work_order_id)
  )
  with check (
    company_id = (select public.current_company_id())
    and public.can_edit_work_order(work_order_id)
  );

create policy "work_order_items_delete" on public.work_order_items
  for delete to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.can_edit_work_order(work_order_id)
  );
