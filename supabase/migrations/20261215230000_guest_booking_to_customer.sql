-- "Customer arrived" for a guest booking: the new customer card also gets
-- the email the guest typed, and the car they described goes to the order
-- notes (it is free text, so no vehicle row is guessed from it).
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

  update public.appointments
  set status = 'arrived', work_order_id = v_order, customer_id = v_customer
  where id = a.id;

  return v_order;
end;
$$;
