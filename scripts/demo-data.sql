-- Demo data for showing the app to Autohospidal OÜ (dev project only!).
--
-- * All people, phones, cars and texts are made up. Phones use the
--   +372 5555 0xxx pattern, e-mails use example.com (reserved, never delivered).
-- * Every demo row has an id starting with "deadbeef-", so
--   scripts/demo-data-remove.sql deletes exactly the demo rows and nothing else.
-- * Demo staff have no password: they cannot log in, they only fill the
--   calendar, statistics, payroll and ratings. The real accounts stay untouched;
--   the real mechanic (Artur Valts) also gets some demo work so his own
--   screens are not empty.
-- * Run: supabase db query --remote --yes -f scripts/demo-data.sql
--   To load again, first run scripts/demo-data-remove.sql (a second run fails
--   on the existing demo ids and changes nothing).

begin;

create function pg_temp.did(k int, n int) returns uuid language sql immutable as $$
  select ('deadbeef-' || lpad(k::text, 4, '0') || '-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;

create temp table order_times (id uuid primary key, created_at timestamptz, delivered_at timestamptz, paid boolean) on commit drop;

-- 1–3 services from the price list and 0–3 parts for an order
create function pg_temp.add_lines(p_order uuid, p_company uuid, p_services jsonb, p_parts text[][]) returns void language plpgsql as $f$
declare
  e jsonb; k int := 0; p int;
begin
  for e in select x from jsonb_array_elements(p_services) x order by random() limit 1 + floor(random() * 3)::int loop
    k := k + 1;
    insert into public.work_order_items (company_id, work_order_id, type, catalog_item_id, name, unit, quantity, unit_price_cents, vat_rate, sort_order)
    values (p_company, p_order, 'service', (e ->> 'id')::uuid, e ->> 'name', e ->> 'unit',
            case when e ->> 'unit' = 'hour' then (1 + floor(random() * 5)) / 2.0 else 1 end,
            (e ->> 'price')::int, (e ->> 'vat')::numeric, k);
  end loop;
  for p in select g from generate_series(1, floor(random() * 4)::int) g loop
    k := k + 1;
    insert into public.work_order_items (company_id, work_order_id, type, name, unit, quantity, unit_price_cents, vat_rate, sort_order)
    select p_company, p_order, 'part', p_parts[i][1], 'piece', case when p_parts[i][1] like '%(l)%' then 5 else 1 end, p_parts[i][2]::int, 24, k
    from (select 1 + floor(random() * array_length(p_parts, 1))::int as i) r;
  end loop;
end;
$f$;

do $$
declare
  v_company uuid := (select id from public.companies where reg_code = '11696358');
  v_owner uuid := (select id from public.profiles where company_id = (select id from public.companies where reg_code = '11696358') and role = 'owner' order by created_at limit 1);
  v_artur uuid := (select id from public.profiles where company_id = (select id from public.companies where reg_code = '11696358') and role = 'mechanic' and full_name = 'Artur Valts' limit 1);
  v_today date := (now() at time zone 'Europe/Tallinn')::date;
  v_mechs uuid[];
  v_people text[] := array[
    'Mart Tamm', 'Kadri Saar', 'Jaan Kuusk', 'Liis Mägi', 'Andres Põld', 'Tiina Lepp', 'Margus Rebane',
    'Kristi Vaher', 'Rein Ots', 'Anu Pärn', 'Toomas Kivi', 'Pille Raud', 'Priit Sepp', 'Merike Jõgi',
    'Sergei Smirnov', 'Olga Petrova', 'Dmitri Volkov', 'Natalja Kuznetsova', 'Aleksei Popov',
    'Irina Sokolova', 'Igor Morozov', 'Jelena Pavlova', 'Viktor Lebedev', 'Svetlana Orlova'];
  v_firms text[] := array['Tartu Ehitusmeister OÜ', 'Emajõe Logistika AS', 'Roheline Aed OÜ', 'Lõunakeskuse Kuller OÜ'];
  v_cars text[][] := array[
    ['Toyota', 'Corolla'], ['Toyota', 'RAV4'], ['Volkswagen', 'Golf'], ['Volkswagen', 'Passat'], ['Škoda', 'Octavia'],
    ['Škoda', 'Superb'], ['Audi', 'A4'], ['Audi', 'A6'], ['BMW', '320d'], ['BMW', 'X5'], ['Volvo', 'V60'],
    ['Volvo', 'XC90'], ['Mercedes-Benz', 'C 220'], ['Ford', 'Focus'], ['Ford', 'Transit'], ['Opel', 'Astra'],
    ['Nissan', 'Qashqai'], ['Kia', 'Ceed'], ['Hyundai', 'Tucson'], ['Mazda', '6'], ['Honda', 'CR-V'],
    ['Peugeot', '308'], ['Renault', 'Kangoo'], ['Subaru', 'Forester']];
  v_letters text := 'ABCDEFGHJKLMNPRSTUVX';
  v_complaints text[] := array[
    'Pidurid kriuksuvad', 'Õlivahetus ja hooldus', 'Mootori tuli põleb', 'Konditsioneer ei jahuta',
    'Rehvivahetus', 'Kolin esisillast', 'Aku tühjeneb', 'Auto tõmbab paremale', 'Ostueelne kontroll',
    'Summuti katki, vaja keevitada', 'Tuled ei põle', 'Service tuli põleb', 'Uks ei lukustu'];
  v_parts text[][] := array[
    ['Piduriklotsid esi', '5490'], ['Piduriketas esi (tk)', '4290'], ['Õlifilter', '1290'], ['Mootoriõli 5W-30 (l)', '1190'],
    ['Õhufilter', '1890'], ['Salongifilter', '1590'], ['Aku 74Ah', '11900'], ['Stabilisaatori varras', '2890'],
    ['Esituli pirn H7', '890'], ['Kliimagaas R134a (100 g)', '1500'], ['Summuti klamber', '690'], ['Kojamehe kumm', '1290']];
  v_services jsonb;
  s record;
  i int; j int; n int;
  v_customer uuid; v_vehicle uuid; v_order uuid; v_mech uuid;
  v_day date; v_start timestamptz; v_status text; v_kind text;
begin
  if v_company is null or v_owner is null then
    raise exception 'Autohospidal OÜ (reg 11696358) with an owner not found';
  end if;

  -- -------------------------------------------------------------------------
  -- Staff: 2 demo mechanics + 1 demo admin (no password, cannot log in)
  -- -------------------------------------------------------------------------
  insert into auth.users (id, email, aud, role, instance_id)
  values (pg_temp.did(1, 1), 'demo-marko@demo.invalid', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
         (pg_temp.did(1, 2), 'demo-sergei@demo.invalid', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
         (pg_temp.did(1, 3), 'demo-liisa@demo.invalid', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
  insert into public.profiles (id, company_id, full_name, role, phone)
  values (pg_temp.did(1, 1), v_company, 'Marko Kask', 'mechanic', '+372 5555 0101'),
         (pg_temp.did(1, 2), v_company, 'Sergei Ivanov', 'mechanic', '+372 5555 0102'),
         (pg_temp.did(1, 3), v_company, 'Liisa Tamm', 'admin', '+372 5555 0103');
  v_mechs := array[pg_temp.did(1, 1), pg_temp.did(1, 2)] || case when v_artur is not null then array[v_artur] else '{}'::uuid[] end;

  insert into public.staff_pay_rates (id, company_id, user_id, valid_from, hourly_rate_cents, created_by)
  values (pg_temp.did(2, 1), v_company, pg_temp.did(1, 1), v_today - 120, 1300, v_owner),
         (pg_temp.did(2, 2), v_company, pg_temp.did(1, 1), v_today - 20, 1400, v_owner),
         (pg_temp.did(2, 3), v_company, pg_temp.did(1, 2), v_today - 120, 1250, v_owner),
         (pg_temp.did(2, 4), v_company, pg_temp.did(1, 3), v_today - 120, 1100, v_owner);
  if v_artur is not null then
    insert into public.staff_pay_rates (id, company_id, user_id, valid_from, hourly_rate_cents, created_by)
    values (pg_temp.did(2, 5), v_company, v_artur, v_today - 120, 1200, v_owner)
    on conflict (user_id, valid_from) do nothing;
  end if;

  -- -------------------------------------------------------------------------
  -- Customers and cars
  -- -------------------------------------------------------------------------
  perform setseed(0.2026);
  for i in 1 .. array_length(v_people, 1) loop
    insert into public.customers (id, company_id, kind, name, phone, email, language, marketing_consent, consent_at, created_at)
    values (pg_temp.did(3, i), v_company, 'person', v_people[i], '+372 5555 0' || lpad((200 + i)::text, 3, '0'),
            case when i % 3 <> 0 then lower(translate(replace(v_people[i], ' ', '.'), 'äõöüšž', 'aoousz')) || '@example.com' end,
            case when i > 14 then 'ru' else 'et' end, i % 4 = 0, case when i % 4 = 0 then now() - interval '60 days' end,
            now() - ((130 - i * 3) || ' days')::interval);
  end loop;
  for i in 1 .. array_length(v_firms, 1) loop
    insert into public.customers (id, company_id, kind, name, reg_code, phone, email, language, created_at)
    values (pg_temp.did(3, 100 + i), v_company, 'company', v_firms[i], (14000000 + i * 1371)::text,
            '+372 5555 0' || lpad((300 + i)::text, 3, '0'), 'arved' || i || '@example.com', 'et', now() - interval '120 days');
  end loop;

  n := 0;
  for s in select id, row_number() over (order by id) as rn from public.customers where id::text like 'deadbeef-0003-%' loop
    for j in 1 .. case when s.rn % 5 = 0 then 2 else 1 end loop
      n := n + 1;
      insert into public.vehicles (id, company_id, customer_id, plate, make, model, year, mileage_km)
      values (pg_temp.did(4, n), v_company, s.id,
              lpad((100 + (n * 37) % 899)::text, 3, '0')
                || substr(v_letters, 1 + (n * 7) % 20, 1) || substr(v_letters, 1 + (n * 11) % 20, 1) || substr(v_letters, 1 + (n * 3) % 20, 1),
              v_cars[1 + (n - 1) % 24][1], v_cars[1 + (n - 1) % 24][2], 2008 + (n * 5) % 16, 40000 + (n * 9137) % 220000);
    end loop;
  end loop;

  -- -------------------------------------------------------------------------
  -- Work orders: ~3 months of history + what is in the workshop today
  -- -------------------------------------------------------------------------
  select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'unit', unit, 'price', price_cents, 'vat', vat_rate, 'cat', category))
    into v_services
  from public.service_catalog
  where company_id = v_company and is_active and category in ('repair', 'diagnostics', 'tires');

  n := 0;
  for i in 0 .. 95 loop
    v_day := v_today - 95 + i;
    continue when extract(isodow from v_day) > 5 or v_day >= v_today;
    for j in 1 .. 1 + floor(random() * 2.2)::int loop
      n := n + 1;
      select v.id, v.customer_id into v_vehicle, v_customer
      from public.vehicles v where v.id::text like 'deadbeef-0004-%' order by random() limit 1;
      v_mech := v_mechs[1 + floor(random() * array_length(v_mechs, 1))::int];
      v_start := (v_day + time '09:00' + (floor(random() * 6) || ' hours')::interval) at time zone 'Europe/Tallinn';
      insert into public.work_orders (id, company_id, customer_id, vehicle_id, assigned_to, status, mileage_km, complaint, created_by)
      values (pg_temp.did(5, n), v_company, v_customer, v_vehicle, v_mech, 'accepted',
              (select mileage_km from public.vehicles where id = v_vehicle), v_complaints[1 + floor(random() * 13)::int], v_owner)
      returning id into v_order;
      perform pg_temp.add_lines(v_order, v_company, v_services, v_parts);
      update public.work_orders set status = 'delivered' where id = v_order;
      -- historical times (set below with triggers off)
      insert into order_times values (v_order, v_start,
        v_start + ((2 + floor(random() * 30)) || ' hours')::interval,
        random() < 0.93);
    end loop;
  end loop;

  -- in the workshop now
  for i in 1 .. 7 loop
    n := n + 1;
    select v.id, v.customer_id into v_vehicle, v_customer
    from public.vehicles v where v.id::text like 'deadbeef-0004-%' order by random() limit 1;
    v_status := (array['accepted', 'accepted', 'in_progress', 'in_progress', 'waiting_parts', 'ready', 'accepted'])[i];
    insert into public.work_orders (id, company_id, customer_id, vehicle_id, assigned_to, status, mileage_km, complaint, created_by)
    values (pg_temp.did(5, n), v_company, v_customer, v_vehicle,
            case when i = 7 then null else v_mechs[1 + (i % array_length(v_mechs, 1))] end,
            'accepted', (select mileage_km from public.vehicles where id = v_vehicle), v_complaints[1 + (i * 3) % 13], v_owner)
    returning id into v_order;
    if i > 1 then perform pg_temp.add_lines(v_order, v_company, v_services, v_parts); end if;
    update public.work_orders set status = v_status where id = v_order;
    insert into order_times values (v_order,
      (v_today - (i % 3) + time '08:30' + (i || ' minutes')::interval) at time zone 'Europe/Tallinn', null, false);
  end loop;

  -- -------------------------------------------------------------------------
  -- Calendar: past visits and the next two weeks
  -- -------------------------------------------------------------------------
  n := 0;
  for i in -10 .. 14 loop
    v_day := v_today + i;
    continue when extract(isodow from v_day) > 5;
    for j in 0 .. 3 + (i % 3) loop
      continue when random() < 0.25;
      n := n + 1;
      select v.id, v.customer_id into v_vehicle, v_customer
      from public.vehicles v where v.id::text like 'deadbeef-0004-%' order by random() limit 1;
      v_start := (v_day + time '09:00' + (j * 2 || ' hours')::interval) at time zone 'Europe/Tallinn';
      insert into public.appointments (id, company_id, customer_id, vehicle_id, assigned_to, service_id, title, starts_at, ends_at, status, source,
                                       contact_name, contact_phone, car_text)
      select pg_temp.did(6, n), v_company,
             case when n % 6 = 0 then null else v_customer end,
             case when n % 6 = 0 then null else v_vehicle end,
             case when n % 5 = 0 then null else v_mechs[1 + (j % array_length(v_mechs, 1))] end,
             (e ->> 'id')::uuid, e ->> 'name', v_start, v_start + interval '1 hour',
             case when v_day < v_today then (case when n % 9 = 0 then 'no_show' else 'arrived' end) else 'scheduled' end,
             case when n % 4 = 0 then 'online' else 'staff' end,
             case when n % 6 = 0 then (array['Karl Mets', 'Anna Ivanova', 'Peeter Lill'])[1 + n % 3] end,
             case when n % 6 = 0 then '+372 5555 0' || lpad((400 + n)::text, 3, '0') end,
             case when n % 6 = 0 then (array['Toyota Avensis', 'VW Touran', 'Škoda Fabia'])[1 + n % 3] end
      from (select e from jsonb_array_elements(v_services) e order by random() limit 1) x;
    end loop;
  end loop;

  -- -------------------------------------------------------------------------
  -- Tire hotel
  -- -------------------------------------------------------------------------
  n := 0;
  for s in select v.id, v.customer_id from public.vehicles v where v.id::text like 'deadbeef-0004-%' order by v.id limit 20 loop
    n := n + 1;
    insert into public.tire_sets (id, company_id, customer_id, vehicle_id, season, brand, size, quantity, with_rims, tread_mm,
                                  location, status, stored_at, created_by)
    values (pg_temp.did(7, n), v_company, s.customer_id, s.id,
            (array['summer', 'summer', 'all_season', 'winter_friction'])[1 + n % 4],
            (array['Nokian', 'Michelin', 'Continental', 'Hankook', 'Bridgestone'])[1 + n % 5],
            (array['205/55 R16', '225/45 R17', '195/65 R15', '235/55 R18'])[1 + n % 4], 4, n % 3 = 0,
            4 + (n % 5) * 0.8, case when n <= 17 then chr(65 + (n - 1) / 6) || '-' || lpad((1 + (n - 1) % 6)::text, 2, '0') end,
            case when n <= 17 then 'stored' else 'returned' end, now() - ((40 + n) || ' days')::interval, v_owner);
  end loop;

  -- -------------------------------------------------------------------------
  -- Rental fleet and rentals
  -- -------------------------------------------------------------------------
  insert into public.fleet_cars (id, company_id, plate, make, model, year, description, sort_order)
  values (pg_temp.did(8, 1), v_company, '512RKT', 'Toyota', 'Yaris', 2019, 'Automaat, 5 ust', 1),
         (pg_temp.did(8, 2), v_company, '338MHS', 'Škoda', 'Fabia', 2020, 'Manuaal, universaal', 2),
         (pg_temp.did(8, 3), v_company, '771TVB', 'Volkswagen', 'Golf', 2018, 'Automaat, diisel', 3);
  insert into public.rentals (id, company_id, car_id, customer_id, kind, status, starts_at, ends_at, daily_price_cents,
                              deposit_cents, conditions_confirmed, mileage_out, created_by)
  values
    (pg_temp.did(9, 1), v_company, pg_temp.did(8, 1), pg_temp.did(3, 2), 'rental', 'booked', now() - interval '30 days', now() - interval '27 days', 2500, 20000, true, 81200, v_owner),
    (pg_temp.did(9, 2), v_company, pg_temp.did(8, 2), pg_temp.did(3, 5), 'replacement', 'booked', now() - interval '18 days', now() - interval '16 days', 3000, 0, true, 64100, v_owner),
    (pg_temp.did(9, 3), v_company, pg_temp.did(8, 3), pg_temp.did(3, 9), 'rental', 'booked', now() - interval '9 days', now() - interval '6 days', 2500, 20000, true, 120300, v_owner),
    (pg_temp.did(9, 4), v_company, pg_temp.did(8, 1), pg_temp.did(3, 16), 'rental', 'booked', now() + interval '3 days', now() + interval '6 days', 2500, 20000, false, null, v_owner);
  -- a replacement car for a customer whose car is in the workshop right now
  select w.id, w.customer_id into v_order, v_customer from public.work_orders w
  where w.id::text like 'deadbeef-0005-%' and w.status = 'in_progress' and w.customer_id is not null limit 1;
  if v_order is not null then
    insert into public.rentals (id, company_id, car_id, customer_id, work_order_id, kind, status, starts_at, ends_at,
                                daily_price_cents, deposit_cents, conditions_confirmed, mileage_out, created_by)
    values (pg_temp.did(9, 5), v_company, pg_temp.did(8, 2), v_customer, v_order, 'replacement', 'active',
            now() - interval '1 day', now() + interval '2 days', 3000, 0, true, 64850, v_owner);
  end if;

  -- -------------------------------------------------------------------------
  -- Roadside help
  -- -------------------------------------------------------------------------
  for i in 1 .. 9 loop
    v_kind := case when i % 3 = 0 then 'jump_start' else 'tow' end;
    insert into public.roadside_jobs (id, company_id, kind, zone, status, customer_id, contact_name, contact_phone, car_text,
                                      pickup_address, dropoff_address, distance_km, unit_price_cents, min_charge_cents,
                                      assigned_to, scheduled_at, created_by)
    values (pg_temp.did(10, i), v_company, v_kind, case when i % 4 = 0 then 'outside' else 'city' end,
            case when i = 9 then 'new' when i = 8 then 'on_way' else 'done' end,
            case when i % 2 = 0 then pg_temp.did(3, i) end,
            case when i % 2 = 1 then (array['Karl Mets', 'Anna Ivanova', 'Peeter Lill', 'Marta Kull', 'Oleg Titov'])[1 + i % 5] end,
            case when i % 2 = 1 then '+372 5555 0' || lpad((500 + i)::text, 3, '0') end,
            case when i % 2 = 1 then (array['Opel Zafira', 'Audi A3', 'VW Polo', 'Toyota Prius', 'Kia Rio'])[1 + i % 5] end,
            (array['Riia 140, Tartu', 'Turu 14, Tartu', 'Ringtee 75, Tartu', 'Elva, Kesk 8', 'Annelinn, Kalda tee 30'])[1 + i % 5],
            'Aardla 25a, Tartu', case when i % 4 = 0 then 18 + i * 2 end,
            case when i % 4 = 0 then case when v_kind = 'tow' then 90 else 80 end else case when v_kind = 'tow' then 3500 else 3000 end end,
            case when i % 4 = 0 then 3500 end,
            v_mechs[1 + i % array_length(v_mechs, 1)], now() - ((i * 7) || ' days')::interval, v_owner);
  end loop;

  -- -------------------------------------------------------------------------
  -- Work shifts (timer) for the last 4 weeks
  -- -------------------------------------------------------------------------
  n := 0;
  for i in 1 .. 28 loop
    v_day := v_today - i;
    continue when extract(isodow from v_day) > 5;
    for j in 1 .. array_length(v_mechs, 1) loop
      continue when random() < 0.1;
      n := n + 1;
      v_start := (v_day + time '08:00' + (floor(random() * 40) || ' minutes')::interval) at time zone 'Europe/Tallinn';
      insert into public.work_shifts (id, company_id, user_id, started_at, ended_at)
      values (pg_temp.did(11, n), v_company, v_mechs[j], v_start, v_start + ((8 * 60 + floor(random() * 90)) || ' minutes')::interval);
    end loop;
  end loop;
  -- demo mechanics are at work today
  for j in 1 .. 2 loop
    n := n + 1;
    insert into public.work_shifts (id, company_id, user_id, started_at)
    values (pg_temp.did(11, n), v_company, v_mechs[j], least(now() - interval '10 minutes', (v_today + time '08:05') at time zone 'Europe/Tallinn'));
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Historical times, payments and reviews (triggers off: they would stamp "now")
-- ---------------------------------------------------------------------------
set local session_replication_role = replica;

update public.work_orders w
set created_at = t.created_at,
    status_changed_at = coalesce(t.delivered_at, t.created_at),
    delivered_at = t.delivered_at,
    due_date = case when t.delivered_at is not null then (t.delivered_at at time zone 'Europe/Tallinn')::date
                    + case when c.kind = 'company' then 14 else 0 end end,
    paid_at = case when t.paid and t.delivered_at is not null then t.delivered_at + interval '10 minutes' end,
    payment_method = case when t.paid and t.delivered_at is not null
                          then (array['card', 'card', 'cash', 'transfer'])[1 + (abs(hashtext(w.id::text)) % 4)] end
from order_times t, public.customers c
where w.id = t.id and c.id = w.customer_id;
update public.work_order_items i set created_at = w.created_at from public.work_orders w
where i.work_order_id = w.id and w.id::text like 'deadbeef-%';

update public.appointments set created_at = starts_at - interval '3 days' where id::text like 'deadbeef-%';
update public.rentals
set status = 'returned', handed_over_at = starts_at, returned_at = ends_at,
    deposit_status = case when deposit_cents > 0 then 'returned' else 'none' end
where id::text like 'deadbeef-0009-%' and ends_at < now();
update public.roadside_jobs set done_at = scheduled_at + interval '50 minutes', created_at = scheduled_at
where id::text like 'deadbeef-%' and status = 'done';

-- reviews of about half of the delivered orders, a few shown on the site
insert into public.reviews (id, company_id, work_order_id, customer_id, mechanic_id, workshop_rating, mechanic_rating, comment,
                            is_public, approved_at, created_at, updated_at)
select pg_temp.did(12, x.rn::int), x.company_id, x.id, x.customer_id, x.assigned_to, x.r, greatest(1, least(5, x.r - (x.rn % 7 = 0)::int)),
       case when x.language = 'ru' then (array[
         'Машину сделали быстро, цену назвали заранее.', 'Хороший сервис, объяснили, что и зачем меняли.',
         'Профессионалы, буду обращаться ещё.', 'Вежливо и аккуратно, рекомендую.', null])[1 + x.rn % 5]
       else (array[
         'Kiire ja korralik töö, hind oli enne teada.', 'Väga sõbralik teenindus, soovitan!', 'Auto sai tehtud samal päeval.',
         'Kõik selgitati arusaadavalt ära.', 'Hea hinna ja kvaliteedi suhe.', 'Ootasin veidi kauem kui lubati, aga töö on hea.',
         'Rehvivahetus läks kiiresti, ootamist polnud.', null])[1 + x.rn % 8] end,
       x.rn % 4 = 1 and x.r >= 4, case when x.rn % 4 = 1 and x.r >= 4 then x.delivered_at + interval '3 days' end,
       x.delivered_at + interval '1 day', x.delivered_at + interval '1 day'
from (
  select w.*, c.language, row_number() over (order by w.delivered_at) as rn,
         (array[5, 5, 5, 4, 5, 4, 5, 3, 5, 4, 5, 2])[1 + (row_number() over (order by w.delivered_at)) % 12] as r
  from public.work_orders w
  join public.customers c on c.id = w.customer_id
  where w.id::text like 'deadbeef-%' and w.status = 'delivered'
    and abs(hashtext(w.id::text)) % 2 = 0
) x;

set local session_replication_role = origin;

select
  (select count(*) from public.customers where id::text like 'deadbeef-%') as customers,
  (select count(*) from public.vehicles where id::text like 'deadbeef-%') as vehicles,
  (select count(*) from public.work_orders where id::text like 'deadbeef-%') as orders,
  (select count(*) from public.appointments where id::text like 'deadbeef-%') as appointments,
  (select count(*) from public.tire_sets where id::text like 'deadbeef-%') as tire_sets,
  (select count(*) from public.rentals where id::text like 'deadbeef-%') as rentals,
  (select count(*) from public.roadside_jobs where id::text like 'deadbeef-%') as roadside,
  (select count(*) from public.work_shifts where id::text like 'deadbeef-%') as shifts,
  (select count(*) from public.reviews where id::text like 'deadbeef-%') as reviews;

commit;
