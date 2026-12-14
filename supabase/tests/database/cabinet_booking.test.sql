-- Booking through the customer cabinet and "registered customers only".
-- Runs inside a transaction and rolls back: leaves no data behind.

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select no_plan();

insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'owner-a@test.invalid', 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'owner-b@test.invalid', 'authenticated', 'authenticated'),
  ('cccccccc-0000-4000-8000-000000000003', 'jaan@test.invalid',    'authenticated', 'authenticated'),
  ('dddddddd-0000-4000-8000-000000000004', 'mari@test.invalid',    'authenticated', 'authenticated');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","email":"owner-a@test.invalid"}', true);
select public.create_company('Garage A', 'Owner A');
insert into public.booking_settings (company_id, enabled, slug, capacity) values (public.current_company_id(), true, 'garage-a', 2);
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated","email":"owner-b@test.invalid"}', true);
select public.create_company('Garage B', 'Owner B');
insert into public.booking_settings (company_id, enabled, slug) values (public.current_company_id(), true, 'garage-b');

reset role;
insert into public.service_catalog (company_id, name, category, unit, price_cents, vat_rate, duration_min, bookable)
select id, 'Rehvivahetus', 'tires', 'set', 4000, 24, 60, true from public.companies where name in ('Garage A', 'Garage B');
create temp table _x as
  select current_date + (8 - extract(isodow from current_date)::int) as monday,
         (select sc.id from public.service_catalog sc join public.companies c on c.id = sc.company_id where c.name = 'Garage A') as svc_a,
         (select sc.id from public.service_catalog sc join public.companies c on c.id = sc.company_id where c.name = 'Garage B') as svc_b;
grant select on _x to public;

-- Jaan: customer of Garage A with a car; Mari: customer of Garage B
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated","email":"jaan@test.invalid"}', true);
select public.register_customer('garage-a', 'Jaan Tamm', '+372 5123 4567', 'et', false);
select public.save_my_vehicle('123ABC', 'Toyota', 'Corolla');
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-4000-8000-000000000004","role":"authenticated","email":"mari@test.invalid"}', true);
select public.register_customer('garage-b', 'Mari Mets', '+372 5555 5555', 'et', false);
reset role;
create temp table _v as select id from public.vehicles where plate = '123ABC';
grant select on _v to public;
set local role authenticated;

-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated","email":"jaan@test.invalid"}', true);
select is(public.public_booking_info('garage-a')->>'require_account', 'false', 'guests may book by default');
select is(public.public_booking_info('garage-a')->>'accounts_enabled', 'true', 'page knows cabinets are on');

select lives_ok(
  $$ select public.book_as_customer('garage-a', (select svc_a from _x), (select monday from _x), '10:00', (select id from _v), null, 'Talverehvid') $$,
  'Jaan books with his car');
reset role;
select is((select c.name from public.appointments a join public.customers c on c.id = a.customer_id where a.notes = 'Talverehvid'),
  'Jaan Tamm', 'booking is linked to his customer record');
select is((select vehicle_id from public.appointments where notes = 'Talverehvid'), (select id from _v), 'and to his car');
select is((select contact_phone from public.appointments where notes = 'Talverehvid'), '+372 5123 4567', 'phone taken from his profile');
select is((select source from public.appointments where notes = 'Talverehvid'), 'online', 'marked as online booking');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated","email":"jaan@test.invalid"}', true);
select is(jsonb_array_length(public.my_appointments()), 1, 'Jaan sees it in his cabinet');

-- Mari's car is not Jaan's
select throws_ok(
  $$ select public.book_as_customer('garage-a', (select svc_a from _x), (select monday from _x), '11:00', gen_random_uuid()) $$,
  'P0001', 'invalid', 'cannot book with a car that is not his');
-- Jaan is not a customer of Garage B
select throws_ok(
  $$ select public.book_as_customer('garage-b', (select svc_b from _x), (select monday from _x), '10:00') $$,
  '42501', 'not_customer', 'cannot book as customer in another company');
-- a staff member is not a customer
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","email":"owner-a@test.invalid"}', true);
select throws_ok(
  $$ select public.book_as_customer('garage-a', (select svc_a from _x), (select monday from _x), '10:00') $$,
  '42501', 'not_customer', 'staff cannot book as customer');

-- Rate limit: 3 online bookings per customer per day
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated","email":"jaan@test.invalid"}', true);
select public.book_as_customer('garage-a', (select svc_a from _x), (select monday from _x), '12:00', null, 'Audi');
select public.book_as_customer('garage-a', (select svc_a from _x), (select monday from _x), '13:00');
select throws_ok(
  $$ select public.book_as_customer('garage-a', (select svc_a from _x), (select monday from _x), '14:00') $$,
  'P0001', 'rate_limited', 'fourth booking in a day is refused');

-- Registered customers only
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","email":"owner-a@test.invalid"}', true);
select lives_ok($$ update public.booking_settings set require_account = true $$, 'owner turns on "registered only"');
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is(public.public_booking_info('garage-a')->>'require_account', 'true', 'page shows registered only');
select throws_ok(
  $$ select public.public_book('garage-a', (select svc_a from _x), (select monday from _x), '15:00', 'Guest', '+372 5000 0000', null, null, null, true) $$,
  'P0001', 'account_required', 'guest cannot book when registered only');
select throws_ok(
  $$ select public.book_as_customer('garage-a', (select svc_a from _x), (select monday from _x), '15:00') $$,
  '42501', null, 'anon cannot call customer booking');
-- other company still takes guests
select lives_ok(
  $$ select public.public_book('garage-b', (select svc_b from _x), (select monday from _x), '15:00', 'Guest', '+372 5000 0000', null, null, null, true) $$,
  'other company still accepts guests');

-- With cabinets switched off, "registered only" does not lock everybody out
reset role;
update public.booking_settings set accounts_enabled = false where slug = 'garage-a';
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is(public.public_booking_info('garage-a')->>'require_account', 'false', 'without cabinets guests can book again');

-- Mechanic of Garage B cannot change Garage A settings
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated","email":"owner-b@test.invalid"}', true);
update public.booking_settings set require_account = true where slug = 'garage-a';
reset role;
select is((select require_account from public.booking_settings where slug = 'garage-a'), true, 'value unchanged by another company');
select is((select require_account from public.booking_settings where slug = 'garage-b'), false, 'other company setting untouched');

reset role;
select * from finish();
rollback;
