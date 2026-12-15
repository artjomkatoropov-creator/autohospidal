-- Mechanics work on their own, without the owner:
-- * "Customer arrived" (start_work_order_from_appointment) and "did not come"
--   work for every staff member. The order goes to the booked mechanic; an
--   unassigned booking goes to the mechanic who received the customer.
-- * Orders nobody has taken yet (assigned_to is null, not delivered) are
--   visible to every staff member, and a mechanic takes one with
--   take_work_order(). Other mechanics' orders stay hidden.

create or replace function public.start_work_order_from_appointment(p_appointment_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  a public.appointments;
  v_customer uuid;
  v_order uuid;
begin
  -- any active staff member of the company (mechanics too) marks the arrival
  select * into a from public.appointments
  where id = p_appointment_id and company_id = public.current_company_id() for update;
  if not found or public.current_company_id() is null then
    raise exception 'appointment not found' using errcode = '42501';
  end if;
  if a.status not in ('scheduled', 'arrived') then
    raise exception 'appointment not active' using errcode = '22023';
  end if;
  if a.work_order_id is not null then
    return a.work_order_id;
  end if;

  v_customer := a.customer_id;
  if v_customer is null then
    insert into public.customers (company_id, name, phone, email)
    values (a.company_id, btrim(a.contact_name), a.contact_phone, a.contact_email)
    returning id into v_customer;
  end if;

  insert into public.work_orders (company_id, customer_id, vehicle_id, assigned_to, complaint, notes)
  values (a.company_id, v_customer, a.vehicle_id,
          coalesce(a.assigned_to, case when not public.is_manager() then auth.uid() end),
          nullif(concat_ws(E'\n', a.title, a.notes), ''),
          case when a.vehicle_id is null and a.car_text is not null then a.car_text end)
  returning id into v_order;

  if a.service_id is not null then
    insert into public.work_order_items
      (company_id, work_order_id, type, catalog_item_id, name, unit, quantity, unit_price_cents, vat_rate, sort_order)
    select a.company_id, v_order, 'service', s.id, s.name, s.unit, 1, s.price_cents, s.vat_rate, 0
    from public.service_catalog s
    where s.id = a.service_id and s.company_id = a.company_id;
  end if;

  update public.appointments
  set status = 'arrived', work_order_id = v_order, customer_id = v_customer
  where id = a.id;

  return v_order;
end;
$$;

-- "Did not come" / back to "scheduled" for every staff member (cancel stays owner/admin).
create or replace function public.set_appointment_attendance(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.current_company_id() is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_status not in ('scheduled', 'no_show') then
    raise exception 'invalid status' using errcode = '22023';
  end if;
  update public.appointments
  set status = p_status
  where id = p_id and company_id = public.current_company_id()
    and work_order_id is null
    and status in ('scheduled', 'no_show');
  if not found then
    raise exception 'appointment not found' using errcode = 'P0002';
  end if;
end;
$$;

-- Unassigned open orders are visible to all staff.
drop policy "work_orders_select" on public.work_orders;
create policy "work_orders_select" on public.work_orders
  for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and ((select public.is_manager()) or assigned_to = (select auth.uid())
         or (assigned_to is null and status <> 'delivered'))
  );

create or replace function public.can_view_work_order(p_order_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.work_orders o
    where o.id = p_order_id
      and o.company_id = public.current_company_id()
      and (public.is_manager() or o.assigned_to = auth.uid()
           or (o.assigned_to is null and o.status <> 'delivered'))
  )
$$;

-- The order guard lets a mechanic set assigned_to only from empty to themself.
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
      or (new.assigned_to is distinct from old.assigned_to
           -- taking a free order for oneself is allowed (take_work_order)
           and not (old.assigned_to is null and new.assigned_to = auth.uid()))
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

-- "Take this order": a free open order becomes mine.
create or replace function public.take_work_order(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.current_company_id() is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.work_orders
  set assigned_to = auth.uid()
  where id = p_id and company_id = public.current_company_id()
    and assigned_to is null and status <> 'delivered';
  if not found then
    raise exception 'order already taken' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.start_work_order_from_appointment(uuid) from public, anon;
revoke execute on function public.set_appointment_attendance(uuid, text) from public, anon;
revoke execute on function public.take_work_order(uuid) from public, anon;
grant execute on function public.start_work_order_from_appointment(uuid) to authenticated;
grant execute on function public.set_appointment_attendance(uuid, text) to authenticated;
grant execute on function public.take_work_order(uuid) to authenticated;
