-- Customer cabinet: a customer sees and changes only their own data.
-- Runs inside a transaction and rolls back: leaves no data behind.

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select no_plan();

insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'owner-a@test.invalid', 'authenticated', 'authenticated'),
  ('cccccccc-0000-4000-8000-000000000003', 'jaan@test.invalid',    'authenticated', 'authenticated'),
  ('dddddddd-0000-4000-8000-000000000004', 'mari@test.invalid',    'authenticated', 'authenticated');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","email":"owner-a@test.invalid"}', true);
select public.create_company('Garage A', 'Owner A');
insert into public.booking_settings (company_id, enabled, slug) values (public.current_company_id(), true, 'garage-a');

select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated","email":"jaan@test.invalid"}', true);
select public.register_customer('garage-a', 'Jaan Tamm', '+372 5123 4567', 'et', false);
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-4000-8000-000000000004","role":"authenticated","email":"mari@test.invalid"}', true);
select public.register_customer('garage-a', 'Mari Mets', null, 'et', false);

-- Jaan adds a car; the workshop does work on it
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated","email":"jaan@test.invalid"}', true);
select throws_ok($$ select public.save_my_vehicle('!!') $$, 'P0001', 'invalid', 'bad plate refused');
select lives_ok($$ select public.save_my_vehicle('123 abc', 'Toyota', 'Corolla', 2015, 150000) $$, 'Jaan adds a car');
select is(public.my_vehicles()->0->>'plate', '123ABC', 'plate is normalized');

reset role;
create temp table _v as select id from public.vehicles where plate = '123ABC';
grant select on _v to public;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","email":"owner-a@test.invalid"}', true);
insert into public.work_orders (company_id, customer_id, vehicle_id, complaint, notes)
select v.company_id, v.customer_id, v.id, 'Brakes squeak', 'INTERNAL: customer was rude' from public.vehicles v;
insert into public.work_order_items (company_id, work_order_id, type, name, unit, quantity, unit_price_cents, vat_rate)
select company_id, id, 'service', 'Brake pads', 'piece', 1, 12400, 24 from public.work_orders;
update public.work_orders set status = 'delivered';
reset role;
insert into public.tire_sets (company_id, customer_id, season, size, location, status, stored_at)
select company_id, id, 'winter_studded', '205/55 R16', 'A-12', 'stored', now() from public.customers where name = 'Jaan Tamm';
insert into public.appointments (company_id, customer_id, title, starts_at, ends_at)
select company_id, id, 'Tyre change', now() + interval '3 days', now() + interval '3 days 1 hour' from public.customers where name = 'Jaan Tamm';
insert into public.appointments (company_id, customer_id, title, starts_at, ends_at)
select company_id, id, 'Soon', now() + interval '1 hour', now() + interval '2 hours' from public.customers where name = 'Jaan Tamm';
insert into public.vehicles (company_id, customer_id, plate) select company_id, id, '999ZZZ' from public.customers where name = 'Mari Mets';
set local role authenticated;

-- Jaan's view
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated","email":"jaan@test.invalid"}', true);
select is(jsonb_array_length(public.my_orders()), 1, 'Jaan sees his order');
select is((public.my_orders()->0->>'total_gross_cents')::int, 12400, 'with the total');
select ok(not (public.my_orders()->0 ? 'notes'), 'internal notes are not shown');
select is(public.my_order((public.my_orders()->0->>'id')::uuid)->'items'->0->>'name', 'Brake pads', 'order lines are shown');
select is(public.my_order((public.my_orders()->0->>'id')::uuid)->>'notes', null, 'order detail has no internal notes');
select ok(public.my_order((public.my_orders()->0->>'id')::uuid)->>'paid_at' is null, 'unpaid order is visible as unpaid');
select is(public.my_tire_sets()->0->>'size', '205/55 R16', 'Jaan sees his tyres');
select ok(not (public.my_tire_sets()->0 ? 'location'), 'storage location is hidden');
select is(jsonb_array_length(public.my_appointments()), 2, 'Jaan sees his bookings');
select is((public.my_vehicles()->0->>'has_history')::boolean, true, 'car has history');
select throws_ok($$ select public.delete_my_vehicle((public.my_vehicles()->0->>'id')::uuid) $$, 'P0001', 'has_history', 'car with history cannot be removed');
select throws_ok($$ select public.save_my_vehicle('999 ZZZ') $$, 'P0001', 'plate_taken', 'plate of another customer is refused');
select throws_ok(
  $$ select public.cancel_my_appointment((select (x->>'id')::uuid from jsonb_array_elements(public.my_appointments()) x where x->>'title' = 'Soon')) $$,
  'P0001', 'too_late', 'cannot cancel less than 2 hours before');
select lives_ok(
  $$ select public.cancel_my_appointment((select (x->>'id')::uuid from jsonb_array_elements(public.my_appointments()) x where x->>'title' = 'Tyre change')) $$,
  'cancels a booking 3 days ahead');
select throws_ok($$ select public.update_my_profile('J', null, 'et', false) $$, 'P0001', 'invalid', 'profile is validated');
select lives_ok($$ select public.update_my_profile('Jaan Tamm', '+372 5000 0000', 'ru', true) $$, 'Jaan updates profile');
select is(public.my_customer_account()->>'language', 'ru', 'language saved');
select throws_ok($$ select public.delete_my_account() $$, 'P0001', 'unpaid', 'cannot delete account with unpaid bills');

-- Mari sees none of Jaan's data
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-4000-8000-000000000004","role":"authenticated","email":"mari@test.invalid"}', true);
select is(jsonb_array_length(public.my_orders()), 0, 'Mari sees no orders of Jaan');
select is(public.my_order((select id from public.work_orders limit 1)), null, 'Mari cannot open Jaan''s order');
select is(jsonb_array_length(public.my_tire_sets()), 0, 'Mari sees no tyres of Jaan');
select is(jsonb_array_length(public.my_vehicles()), 1, 'Mari sees only her car');
select throws_ok($$ select public.save_my_vehicle('555XYZ', p_id => (select id from _v)) $$, 'P0002', null, 'Mari cannot change Jaan''s car');
select throws_ok($$ select public.delete_my_vehicle((select id from _v)) $$, 'P0001', 'has_history', 'Mari cannot remove Jaan''s car');

-- Staff gets nothing from customer functions
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","email":"owner-a@test.invalid"}', true);
select is(jsonb_array_length(public.my_orders()), 0, 'staff is not a customer');
select throws_ok($$ select public.update_my_profile('Owner', null, 'et', false) $$, '42501', null, 'staff cannot use customer changes');
update public.work_orders set paid_at = now(), payment_method = 'card';
reset role;
insert into public.work_orders (company_id, customer_id, complaint)
select company_id, id, 'Second visit' from public.customers where name = 'Jaan Tamm';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated","email":"jaan@test.invalid"}', true);
select throws_ok($$ select public.delete_my_account() $$, 'P0001', 'active_order', 'cannot delete account while a car is in the workshop');
reset role;
delete from public.work_orders where complaint = 'Second visit';
set local role authenticated;

-- Jaan deletes his account (GDPR)
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated","email":"jaan@test.invalid"}', true);
select lives_ok($$ select public.delete_my_account() $$, 'Jaan deletes his account after paying');
reset role;
select is((select count(*) from auth.users where id = 'cccccccc-0000-4000-8000-000000000003')::int, 0, 'login removed');
select is((select count(*) from public.customers where name = 'Jaan Tamm')::int, 0, 'personal data removed');
select is((select count(*) from public.work_orders where customer_id is null and total_gross_cents = 12400)::int, 1, 'order stays for accounting, without the name');

-- Anonymous
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select public.my_orders() $$, '42501', null, 'anon cannot call cabinet functions');

reset role;
select * from finish();
rollback;
