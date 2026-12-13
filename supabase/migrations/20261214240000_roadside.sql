-- Step 12: towing and jump start ("roadside" calls).
--
-- Price (incl. VAT, Autohospidal price list):
--   in Tartu:      fixed per call (tow 35 €, jump start 30 €)
--   outside Tartu: per km (tow 0.90 €/km, min 35 €; jump start 0.80 €/km)
-- The app copies the current prices from the catalog into the job; the
-- database computes the final price.
--
-- Owner/admin create and manage calls; the assigned driver (mechanic)
-- sees own calls and may update status, km and notes.

create table public.roadside_jobs (
  id                uuid primary key default gen_random_uuid(),
  company_id        uuid not null references public.companies (id) on delete cascade,
  kind              text not null check (kind in ('tow', 'jump_start')),
  zone              text not null default 'city' check (zone in ('city', 'outside')),
  status            text not null default 'new' check (status in ('new', 'on_way', 'done', 'cancelled')),
  customer_id       uuid,
  contact_name      text check (char_length(contact_name) <= 200),
  contact_phone     text check (contact_phone ~ '^\+?[0-9 ()-]{5,20}$'),
  vehicle_id        uuid,
  car_text          text check (char_length(car_text) <= 100),
  pickup_address    text check (char_length(pickup_address) <= 300),
  dropoff_address   text check (char_length(dropoff_address) <= 300),
  distance_km       numeric(6, 1) check (distance_km between 0 and 2000),
  unit_price_cents  integer not null check (unit_price_cents between 0 and 1000000),
  min_charge_cents  integer check (min_charge_cents between 0 and 1000000),
  price_cents       integer not null default 0,
  assigned_to       uuid,
  scheduled_at      timestamptz,
  done_at           timestamptz,
  work_order_id     uuid,
  notes             text check (char_length(notes) <= 2000),
  created_by        uuid default auth.uid() references auth.users (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (customer_id is not null or coalesce(char_length(btrim(contact_name)), 0) > 0 or contact_phone is not null),
  foreign key (customer_id, company_id)
    references public.customers (id, company_id) on delete set null (customer_id),
  foreign key (vehicle_id, company_id)
    references public.vehicles (id, company_id) on delete set null (vehicle_id),
  foreign key (assigned_to, company_id)
    references public.profiles (id, company_id) on delete set null (assigned_to),
  foreign key (work_order_id, company_id)
    references public.work_orders (id, company_id) on delete set null (work_order_id)
);

create index roadside_jobs_company_idx on public.roadside_jobs (company_id, status, created_at desc);
create index roadside_jobs_customer_idx on public.roadside_jobs (customer_id);

create trigger roadside_jobs_set_updated_at
  before update on public.roadside_jobs
  for each row execute function public.set_updated_at();

create trigger roadside_jobs_check_vehicle
  before insert or update on public.roadside_jobs
  for each row execute function public.appointments_check_vehicle();

create or replace function public.roadside_jobs_before_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- The driver may only report progress.
  if tg_op = 'UPDATE' and (select public.current_user_role()) = 'mechanic' and (
       new.kind is distinct from old.kind or new.zone is distinct from old.zone
    or new.customer_id is distinct from old.customer_id or new.contact_name is distinct from old.contact_name
    or new.contact_phone is distinct from old.contact_phone or new.vehicle_id is distinct from old.vehicle_id
    or new.unit_price_cents is distinct from old.unit_price_cents
    or new.min_charge_cents is distinct from old.min_charge_cents
    or new.assigned_to is distinct from old.assigned_to or new.work_order_id is distinct from old.work_order_id
  ) then
    raise exception 'driver can only update status, km and notes' using errcode = '42501';
  end if;

  if new.zone = 'outside' then
    new.price_cents := greatest(round(coalesce(new.distance_km, 0) * new.unit_price_cents)::integer,
                                coalesce(new.min_charge_cents, 0));
  else
    new.price_cents := new.unit_price_cents;
  end if;

  if tg_op = 'INSERT' or new.status is distinct from old.status then
    new.done_at := case when new.status = 'done' then now() end;
  end if;
  return new;
end;
$$;

create trigger roadside_jobs_before_write
  before insert or update on public.roadside_jobs
  for each row execute function public.roadside_jobs_before_write();

revoke all on table public.roadside_jobs from anon, authenticated;
grant select, delete on table public.roadside_jobs to authenticated;
grant insert (company_id, kind, zone, status, customer_id, contact_name, contact_phone, vehicle_id,
              car_text, pickup_address, dropoff_address, distance_km, unit_price_cents,
              min_charge_cents, assigned_to, scheduled_at, notes)
  on table public.roadside_jobs to authenticated;
grant update (kind, zone, status, customer_id, contact_name, contact_phone, vehicle_id, car_text,
              pickup_address, dropoff_address, distance_km, unit_price_cents, min_charge_cents,
              assigned_to, scheduled_at, work_order_id, notes)
  on table public.roadside_jobs to authenticated;

alter table public.roadside_jobs enable row level security;

create policy "roadside_select" on public.roadside_jobs
  for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and ((select public.is_manager()) or assigned_to = (select auth.uid()))
  );

create policy "roadside_insert_manager" on public.roadside_jobs
  for insert to authenticated
  with check (company_id = (select public.current_company_id()) and (select public.is_manager()));

create policy "roadside_update" on public.roadside_jobs
  for update to authenticated
  using (
    company_id = (select public.current_company_id())
    and ((select public.is_manager()) or assigned_to = (select auth.uid()))
  )
  with check (
    company_id = (select public.current_company_id())
    and ((select public.is_manager()) or assigned_to = (select auth.uid()))
  );

create policy "roadside_delete_manager" on public.roadside_jobs
  for delete to authenticated
  using (company_id = (select public.current_company_id()) and (select public.is_manager()));

-- ---------------------------------------------------------------------------
-- Bill a call: work order with one line (tow / jump start), linked to the job.
-- A first-time caller becomes a customer. Managers only.
-- ---------------------------------------------------------------------------
create or replace function public.roadside_to_work_order(p_job_id uuid)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  j public.roadside_jobs;
  v_customer uuid;
  v_order uuid;
  v_name text;
begin
  if not (select public.is_manager()) then
    raise exception 'only owner or admin can bill a call' using errcode = '42501';
  end if;
  select * into j from public.roadside_jobs where id = p_job_id for update;
  if not found then
    raise exception 'call not found' using errcode = 'P0002';
  end if;
  if j.work_order_id is not null then
    return j.work_order_id;
  end if;

  v_customer := j.customer_id;
  if v_customer is null then
    insert into public.customers (company_id, name, phone)
    values (j.company_id, coalesce(nullif(btrim(j.contact_name), ''), j.contact_phone), j.contact_phone)
    returning id into v_customer;
  end if;

  insert into public.work_orders (company_id, customer_id, vehicle_id, assigned_to, complaint)
  values (j.company_id, v_customer, j.vehicle_id, j.assigned_to,
          concat_ws(E'\n',
            case j.kind when 'tow' then 'Puksiir' else 'Käivitusabi' end,
            nullif(concat_ws(' → ', j.pickup_address, j.dropoff_address), ''),
            j.car_text, j.notes))
  returning id into v_order;

  v_name := case j.kind when 'tow' then 'Puksiir' else 'Käivitusabi' end
         || case j.zone when 'city' then ' Tartu linna piires' else ' väljaspool Tartut' end;

  if j.zone = 'outside' and coalesce(j.distance_km, 0) > 0
     and round(j.distance_km * j.unit_price_cents) >= coalesce(j.min_charge_cents, 0) then
    insert into public.work_order_items (company_id, work_order_id, type, name, unit, quantity, unit_price_cents, vat_rate)
    values (j.company_id, v_order, 'service', v_name, 'km', j.distance_km, j.unit_price_cents, 24);
  else
    -- city call, or the minimum charge applies
    insert into public.work_order_items (company_id, work_order_id, type, name, unit, quantity, unit_price_cents, vat_rate)
    values (j.company_id, v_order, 'service', v_name, 'piece', 1, j.price_cents, 24);
  end if;

  update public.roadside_jobs set customer_id = v_customer, work_order_id = v_order where id = j.id;
  return v_order;
end;
$$;

revoke execute on function public.roadside_to_work_order(uuid) from public, anon;
grant execute on function public.roadside_to_work_order(uuid) to authenticated;
