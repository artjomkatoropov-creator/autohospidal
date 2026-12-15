-- "Customer arrived": the service chosen in the booking also becomes a
-- priced line of the new work order (quantity 1, price from the catalog),
-- so the total is right without retyping it. Staff can change or remove it.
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
    insert into public.customers (company_id, name, phone, email)
    values (a.company_id, btrim(a.contact_name), a.contact_phone, a.contact_email)
    returning id into v_customer;
  end if;

  insert into public.work_orders (company_id, customer_id, vehicle_id, assigned_to, complaint, notes)
  values (a.company_id, v_customer, a.vehicle_id, a.assigned_to,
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
