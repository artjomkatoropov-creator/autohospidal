-- Customer cabinet: everything goes through these functions.
-- Each one works only for the logged-in customer (current_customer_id())
-- and returns only what the customer should see: no internal notes,
-- no storage locations, no other customers, no staff data.

-- ---------------------------------------------------------------------------
-- Overview data
-- ---------------------------------------------------------------------------
create or replace function public.my_vehicles()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', v.id, 'plate', v.plate, 'make', v.make, 'model', v.model, 'year', v.year,
    'vin', v.vin, 'mileage_km', v.mileage_km,
    'has_history', exists (select 1 from public.work_orders w where w.vehicle_id = v.id)
  ) order by v.created_at), '[]'::jsonb)
  from public.vehicles v
  where v.customer_id = public.current_customer_id()
$$;

create or replace function public.my_orders()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', w.id, 'number_year', w.number_year, 'number', w.number,
    'status', w.status, 'status_changed_at', w.status_changed_at,
    'created_at', w.created_at, 'delivered_at', w.delivered_at,
    'vehicle_id', w.vehicle_id, 'plate', v.plate, 'vehicle_label', w.vehicle_label,
    'mileage_km', w.mileage_km, 'complaint', w.complaint,
    'total_gross_cents', w.total_gross_cents,
    'paid_at', w.paid_at, 'due_date', w.due_date
  ) order by w.created_at desc), '[]'::jsonb)
  from public.work_orders w
  left join public.vehicles v on v.id = w.vehicle_id
  where w.customer_id = public.current_customer_id()
$$;

create or replace function public.my_order(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', w.id, 'number_year', w.number_year, 'number', w.number,
    'status', w.status, 'created_at', w.created_at, 'delivered_at', w.delivered_at,
    'plate', v.plate, 'vehicle_label', w.vehicle_label, 'mileage_km', w.mileage_km,
    'complaint', w.complaint, 'return_old_parts', w.return_old_parts,
    'total_net_cents', w.total_net_cents, 'total_vat_cents', w.total_vat_cents,
    'total_gross_cents', w.total_gross_cents,
    'paid_at', w.paid_at, 'payment_method', w.payment_method, 'due_date', w.due_date,
    'company', jsonb_build_object('name', c.name, 'reg_code', c.reg_code, 'vat_number', c.vat_number,
                                  'address', c.address, 'phone', c.phone, 'email', c.email),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', i.name, 'type', i.type, 'unit', i.unit, 'quantity', i.quantity,
        'unit_price_cents', i.unit_price_cents, 'vat_rate', i.vat_rate
      ) order by i.sort_order, i.created_at)
      from public.work_order_items i where i.work_order_id = w.id
    ), '[]'::jsonb)
  )
  from public.work_orders w
  join public.companies c on c.id = w.company_id
  left join public.vehicles v on v.id = w.vehicle_id
  where w.id = p_id and w.customer_id = public.current_customer_id()
$$;

create or replace function public.my_appointments()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'title', a.title, 'starts_at', a.starts_at, 'ends_at', a.ends_at,
    'status', a.status, 'plate', v.plate, 'car_text', a.car_text,
    'can_cancel', a.status = 'scheduled' and a.starts_at > now() + interval '2 hours'
  ) order by a.starts_at), '[]'::jsonb)
  from public.appointments a
  left join public.vehicles v on v.id = a.vehicle_id
  where a.customer_id = public.current_customer_id()
    and a.starts_at > now() - interval '30 days'
$$;

create or replace function public.my_tire_sets()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'season', t.season, 'brand', t.brand, 'size', t.size, 'quantity', t.quantity,
    'with_rims', t.with_rims, 'tread_mm', t.tread_mm, 'status', t.status,
    'stored_at', t.stored_at, 'returned_at', t.returned_at, 'plate', v.plate
  ) order by t.status, t.stored_at desc nulls last), '[]'::jsonb)
  from public.tire_sets t
  left join public.vehicles v on v.id = t.vehicle_id
  where t.customer_id = public.current_customer_id()
$$;

-- ---------------------------------------------------------------------------
-- Changes the customer may make
-- ---------------------------------------------------------------------------
create or replace function public.my_customer_or_fail()
returns public.customers language plpgsql stable security definer set search_path = '' as $$
declare c public.customers;
begin
  select * into c from public.customers where id = public.current_customer_id();
  if not found then
    raise exception 'not a customer' using errcode = '42501';
  end if;
  return c;
end;
$$;

create or replace function public.update_my_profile(p_name text, p_phone text, p_language text, p_marketing boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  c public.customers := public.my_customer_or_fail();
  v_name text := btrim(coalesce(p_name, ''));
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
begin
  if char_length(v_name) not between 2 and 100
     or (v_phone is not null and v_phone !~ '^\+?[0-9 ()-]{5,20}$')
     or coalesce(p_language, '') not in ('et', 'ru', 'en') then
    raise exception 'invalid';
  end if;
  update public.customers
  set name = v_name, phone = v_phone, language = p_language,
      marketing_consent = coalesce(p_marketing, false),
      consent_at = case
        when coalesce(p_marketing, false) and not c.marketing_consent then now()
        when coalesce(p_marketing, false) then c.consent_at
        else null end
  where id = c.id;
end;
$$;

-- Add (p_id null) or change own car. A plate already known to the workshop
-- under another customer is refused without saying whose it is.
create or replace function public.save_my_vehicle(
  p_id uuid, p_plate text, p_make text, p_model text, p_year integer, p_mileage integer
) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  c public.customers := public.my_customer_or_fail();
  v_plate text := upper(regexp_replace(coalesce(p_plate, ''), '[\s-]', '', 'g'));
  v_id uuid;
begin
  if v_plate !~ '^[A-Z0-9]{1,12}$'
     or char_length(coalesce(p_make, '')) > 60 or char_length(coalesce(p_model, '')) > 60
     or (p_year is not null and p_year not between 1900 and extract(year from now())::int + 1)
     or (p_mileage is not null and p_mileage not between 0 and 5000000) then
    raise exception 'invalid';
  end if;
  if exists (select 1 from public.vehicles where company_id = c.company_id and plate = v_plate
             and customer_id <> c.id) then
    raise exception 'plate_taken';
  end if;

  if p_id is null then
    insert into public.vehicles (company_id, customer_id, plate, make, model, year, mileage_km)
    values (c.company_id, c.id, v_plate, nullif(btrim(p_make), ''), nullif(btrim(p_model), ''), p_year, p_mileage)
    returning id into v_id;
  else
    update public.vehicles
    set plate = v_plate, make = nullif(btrim(p_make), ''), model = nullif(btrim(p_model), ''),
        year = p_year, mileage_km = p_mileage
    where id = p_id and customer_id = c.id
    returning id into v_id;
    if v_id is null then
      raise exception 'not found' using errcode = 'P0002';
    end if;
  end if;
  return v_id;
end;
$$;

-- Remove a car that has no history at the workshop.
create or replace function public.delete_my_vehicle(p_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare c public.customers := public.my_customer_or_fail();
begin
  if exists (select 1 from public.work_orders where vehicle_id = p_id)
     or exists (select 1 from public.appointments where vehicle_id = p_id)
     or exists (select 1 from public.tire_sets where vehicle_id = p_id) then
    raise exception 'has_history';
  end if;
  delete from public.vehicles where id = p_id and customer_id = c.id;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.cancel_my_appointment(p_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare c public.customers := public.my_customer_or_fail();
begin
  update public.appointments set status = 'cancelled'
  where id = p_id and customer_id = c.id and status = 'scheduled' and starts_at > now() + interval '2 hours';
  if not found then
    raise exception 'too_late';
  end if;
end;
$$;

-- GDPR: delete my account and my personal data. Work orders stay for the
-- workshop's accounting, without my name (customer_id is set to null).
-- Not possible while there are unpaid bills.
create or replace function public.delete_my_account()
returns void language plpgsql volatile security definer set search_path = '' as $$
declare c public.customers := public.my_customer_or_fail();
begin
  if exists (select 1 from public.work_orders where customer_id = c.id and status = 'delivered' and paid_at is null) then
    raise exception 'unpaid';
  end if;
  delete from public.customers where id = c.id;
  delete from auth.users where id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges: logged-in users only; each function checks the customer itself.
-- ---------------------------------------------------------------------------
revoke execute on function public.my_vehicles() from public, anon;
revoke execute on function public.my_orders() from public, anon;
revoke execute on function public.my_order(uuid) from public, anon;
revoke execute on function public.my_appointments() from public, anon;
revoke execute on function public.my_tire_sets() from public, anon;
revoke execute on function public.my_customer_or_fail() from public, anon, authenticated;
revoke execute on function public.update_my_profile(text, text, text, boolean) from public, anon;
revoke execute on function public.save_my_vehicle(uuid, text, text, text, integer, integer) from public, anon;
revoke execute on function public.delete_my_vehicle(uuid) from public, anon;
revoke execute on function public.cancel_my_appointment(uuid) from public, anon;
revoke execute on function public.delete_my_account() from public, anon;

grant execute on function public.my_vehicles() to authenticated;
grant execute on function public.my_orders() to authenticated;
grant execute on function public.my_order(uuid) to authenticated;
grant execute on function public.my_appointments() to authenticated;
grant execute on function public.my_tire_sets() to authenticated;
grant execute on function public.update_my_profile(text, text, text, boolean) to authenticated;
grant execute on function public.save_my_vehicle(uuid, text, text, text, integer, integer) to authenticated;
grant execute on function public.delete_my_vehicle(uuid) to authenticated;
grant execute on function public.cancel_my_appointment(uuid) to authenticated;
grant execute on function public.delete_my_account() to authenticated;
