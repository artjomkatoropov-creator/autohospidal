-- Towing / jump start tests.
-- Runs inside a transaction and rolls back: leaves no data behind.

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select no_plan();

insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'owner-a@test.invalid', 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'owner-b@test.invalid', 'authenticated', 'authenticated'),
  ('cccccccc-0000-4000-8000-000000000003', 'driver-a@test.invalid', 'authenticated', 'authenticated'),
  ('dddddddd-0000-4000-8000-000000000004', 'mech-n@test.invalid',  'authenticated', 'authenticated');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
select public.create_company('Garage A', 'Owner A');
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);
select public.create_company('Garage B', 'Owner B');

reset role;
insert into public.profiles (id, company_id, full_name, role)
select 'cccccccc-0000-4000-8000-000000000003', id, 'Driver A', 'mechanic' from public.companies where name = 'Garage A';
insert into public.profiles (id, company_id, full_name, role)
select 'dddddddd-0000-4000-8000-000000000004', id, 'Mechanic N', 'mechanic' from public.companies where name = 'Garage A';
insert into public.customers (company_id, name, phone)
select id, 'Jaan Tamm', '+372 5123 4567' from public.companies where name = 'Garage A';

create temp table _ids as
  select 'customer' as kind, name, id from public.customers
  union all select 'company', name, id from public.companies;
grant select, insert on _ids to public;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);

-- City tow: fixed 35 €
select lives_ok(
  $$ insert into public.roadside_jobs (company_id, kind, zone, customer_id, pickup_address, dropoff_address, unit_price_cents, assigned_to, notes)
     values (public.current_company_id(), 'tow', 'city', (select id from _ids where name = 'Jaan Tamm'), 'Riia 1, Tartu', 'Töökoda',
             3500, 'cccccccc-0000-4000-8000-000000000003', 'city tow') $$,
  'owner registers a city tow'
);
select is((select price_cents from public.roadside_jobs where notes = 'city tow'), 3500, 'city tow costs the fixed price');

-- Outside: 0.90 €/km, minimum 35 €
select lives_ok(
  $$ insert into public.roadside_jobs (company_id, kind, zone, contact_name, contact_phone, car_text, distance_km, unit_price_cents, min_charge_cents, notes)
     values (public.current_company_id(), 'tow', 'outside', 'Uus Helistaja', '+372 5555 5555', 'VW Golf 555XYZ', 20, 90, 3500, 'short') $$,
  'first-time caller tow outside Tartu'
);
select is((select price_cents from public.roadside_jobs where notes = 'short'), 3500, 'minimum charge applies (20 km × 0.90 € < 35 €)');
update public.roadside_jobs set distance_km = 52.5 where notes = 'short';
select is((select price_cents from public.roadside_jobs where notes = 'short'), 4725, 'price follows km (52.5 × 0.90 € = 47.25 €)');

select throws_ok(
  $$ insert into public.roadside_jobs (company_id, kind, unit_price_cents) values (public.current_company_id(), 'jump_start', 3000) $$,
  '23514', null,
  'a call needs a customer, name or phone'
);

-- Driver
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select count(*) from public.roadside_jobs)::int, 1, 'driver sees only own calls');
select lives_ok($$ update public.roadside_jobs set status = 'done', notes = 'city tow, delivered' $$, 'driver marks the call done');
select isnt((select done_at from public.roadside_jobs), null, 'done time set');
select throws_ok($$ update public.roadside_jobs set unit_price_cents = 0 $$, '42501', null, 'driver cannot change the price');
select throws_ok(
  $$ select public.roadside_to_work_order((select id from public.roadside_jobs limit 1)) $$,
  '42501', null, 'driver cannot bill a call');

-- Other mechanic
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is_empty($$ select * from public.roadside_jobs $$, 'other mechanic sees no calls');

-- Owner bills both calls
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
create temp table _o as
  select notes, public.roadside_to_work_order(id) as order_id from public.roadside_jobs;
select is((select total_gross_cents from public.work_orders where id = (select order_id from _o where notes like 'city%')), 3500, 'city tow order total 35 €');
select is((select total_gross_cents from public.work_orders where id = (select order_id from _o where notes = 'short')), 4725, 'km tow order total 47.25 €');
select is((select unit from public.work_order_items where work_order_id = (select order_id from _o where notes = 'short')), 'km', 'km line on the order');
select is((select count(*) from public.customers where name = 'Uus Helistaja')::int, 1, 'first-time caller became a customer');
select is((select public.roadside_to_work_order(id) from public.roadside_jobs where notes = 'short'),
          (select order_id from _o where notes = 'short'), 'billing twice returns the same order');

-- Owner B
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is_empty($$ select * from public.roadside_jobs $$, 'owner B sees nothing of Garage A');
select throws_ok(
  $$ insert into public.roadside_jobs (company_id, kind, contact_phone, unit_price_cents)
     values ((select id from _ids where name = 'Garage A'), 'tow', '+372 5000 0000', 3500) $$,
  '42501', null,
  'owner B cannot write into Garage A'
);

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select * from public.roadside_jobs $$, '42501', null, 'anon cannot read calls');

reset role;
select * from finish();
rollback;
