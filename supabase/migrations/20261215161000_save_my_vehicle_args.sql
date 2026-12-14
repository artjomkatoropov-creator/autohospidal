-- save_my_vehicle: optional arguments last (p_id null = add a new car).
drop function public.save_my_vehicle(uuid, text, text, text, integer, integer);

create or replace function public.save_my_vehicle(
  p_plate text, p_make text default null, p_model text default null,
  p_year integer default null, p_mileage integer default null, p_id uuid default null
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

revoke execute on function public.save_my_vehicle(text, text, text, integer, integer, uuid) from public, anon;
grant execute on function public.save_my_vehicle(text, text, text, integer, integer, uuid) to authenticated;
