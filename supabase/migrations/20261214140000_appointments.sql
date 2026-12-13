-- Step 7: appointments calendar (bookings per mechanic).
--
-- Access: owner/admin see and manage all bookings; a mechanic sees only
-- bookings assigned to them (read-only).
-- A mechanic can never be booked twice at the same time: enforced by an
-- exclusion constraint, so two admins booking at once can't clash.
-- Opening hours (Mon–Fri 9–18) are only a warning in the app: the
-- workshop may sometimes take a car on Saturday.

create extension if not exists btree_gist with schema extensions;

create table public.appointments (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies (id) on delete cascade,
  -- known customer, or only a name/phone for a first-time caller
  customer_id    uuid,
  vehicle_id     uuid,
  contact_name   text check (char_length(contact_name) <= 200),
  contact_phone  text check (contact_phone ~ '^\+?[0-9 ()-]{5,20}$'),
  assigned_to    uuid,
  service_id     uuid references public.service_catalog (id) on delete set null,
  -- what is booked ("Diagnostika", "Rehvivahetus"), shown in the calendar
  title          text check (char_length(title) <= 200),
  starts_at      timestamptz not null,
  ends_at        timestamptz not null,
  status         text not null default 'scheduled' check (status in (
                   'scheduled', 'arrived', 'no_show', 'cancelled')),
  work_order_id  uuid,
  notes          text check (char_length(notes) <= 2000),
  created_by     uuid default auth.uid() references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (ends_at > starts_at and ends_at - starts_at <= interval '12 hours'),
  check (customer_id is not null or char_length(btrim(contact_name)) > 0),
  -- GDPR: a deleted customer's bookings go too
  foreign key (customer_id, company_id)
    references public.customers (id, company_id) on delete cascade,
  foreign key (vehicle_id, company_id)
    references public.vehicles (id, company_id) on delete set null (vehicle_id),
  foreign key (assigned_to, company_id)
    references public.profiles (id, company_id) on delete set null (assigned_to),
  foreign key (work_order_id, company_id)
    references public.work_orders (id, company_id) on delete set null (work_order_id),
  -- one mechanic, one job at a time (cancelled / no-show free the slot)
  constraint appointments_no_overlap exclude using gist (
    assigned_to with =,
    tstzrange(starts_at, ends_at) with &&
  ) where (assigned_to is not null and status in ('scheduled', 'arrived'))
);

create index appointments_company_time_idx on public.appointments (company_id, starts_at);
create index appointments_customer_idx on public.appointments (customer_id);

create trigger appointments_set_updated_at
  before update on public.appointments
  for each row execute function public.set_updated_at();

-- The car must belong to the chosen customer.
create or replace function public.appointments_check_vehicle()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.vehicle_id is not null and new.customer_id is not null
     and (tg_op = 'INSERT' or new.vehicle_id is distinct from old.vehicle_id
          or new.customer_id is distinct from old.customer_id)
     and not exists (
       select 1 from public.vehicles where id = new.vehicle_id and customer_id = new.customer_id
     ) then
    raise exception 'vehicle does not belong to customer' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger appointments_check_vehicle
  before insert or update on public.appointments
  for each row execute function public.appointments_check_vehicle();

-- ---------------------------------------------------------------------------
-- Privileges and RLS
-- ---------------------------------------------------------------------------
revoke all on table public.appointments from anon, authenticated;
grant select, delete on table public.appointments to authenticated;
grant insert (company_id, customer_id, vehicle_id, contact_name, contact_phone, assigned_to,
              service_id, title, starts_at, ends_at, status, notes)
  on table public.appointments to authenticated;
grant update (customer_id, vehicle_id, contact_name, contact_phone, assigned_to,
              service_id, title, starts_at, ends_at, status, notes, work_order_id)
  on table public.appointments to authenticated;

alter table public.appointments enable row level security;

create policy "appointments_select" on public.appointments
  for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and ((select public.is_manager()) or assigned_to = (select auth.uid()))
  );

create policy "appointments_insert_manager" on public.appointments
  for insert to authenticated
  with check (company_id = (select public.current_company_id()) and (select public.is_manager()));

create policy "appointments_update_manager" on public.appointments
  for update to authenticated
  using (company_id = (select public.current_company_id()) and (select public.is_manager()))
  with check (company_id = (select public.current_company_id()) and (select public.is_manager()));

create policy "appointments_delete_manager" on public.appointments
  for delete to authenticated
  using (company_id = (select public.current_company_id()) and (select public.is_manager()));

-- ---------------------------------------------------------------------------
-- "Customer arrived": booking → work order, in one step.
-- Runs with the caller's rights (RLS applies): only managers can do it.
-- A first-time caller becomes a customer.
-- ---------------------------------------------------------------------------
create or replace function public.start_work_order_from_appointment(p_appointment_id uuid)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  a public.appointments;
  v_customer uuid;
  v_order uuid;
begin
  select * into a from public.appointments where id = p_appointment_id for update;
  if not found or not public.is_manager() then
    raise exception 'appointment not found' using errcode = '42501';
  end if;
  if a.work_order_id is not null then
    return a.work_order_id;
  end if;

  v_customer := a.customer_id;
  if v_customer is null then
    insert into public.customers (company_id, name, phone)
    values (a.company_id, btrim(a.contact_name), a.contact_phone)
    returning id into v_customer;
  end if;

  insert into public.work_orders (company_id, customer_id, vehicle_id, assigned_to, complaint)
  values (a.company_id, v_customer, a.vehicle_id, a.assigned_to,
          nullif(concat_ws(E'\n', a.title, a.notes), ''))
  returning id into v_order;

  update public.appointments
  set status = 'arrived', work_order_id = v_order, customer_id = v_customer
  where id = a.id;

  return v_order;
end;
$$;

revoke execute on function public.start_work_order_from_appointment(uuid) from public, anon;
grant execute on function public.start_work_order_from_appointment(uuid) to authenticated;
