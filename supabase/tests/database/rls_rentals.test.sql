-- Rental and replacement car tests.
-- Runs inside a transaction and rolls back: leaves no data behind.

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select no_plan();

insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'owner-a@test.invalid', 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'owner-b@test.invalid', 'authenticated', 'authenticated'),
  ('cccccccc-0000-4000-8000-000000000003', 'mech-a@test.invalid',  'authenticated', 'authenticated');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
select public.create_company('Garage A', 'Owner A');
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);
select public.create_company('Garage B', 'Owner B');

reset role;
insert into public.profiles (id, company_id, full_name, role)
select 'cccccccc-0000-4000-8000-000000000003', id, 'Mechanic A', 'mechanic' from public.companies where name = 'Garage A';
insert into public.customers (company_id, name)
select id, 'Jaan Tamm' from public.companies where name = 'Garage A';
insert into public.customers (company_id, name)
select id, 'Other' from public.companies where name = 'Garage A';
insert into public.work_orders (company_id, customer_id, complaint)
select company_id, id, 'repair' from public.customers where name = 'Jaan Tamm';

create temp table _ids as
  select 'customer' as kind, name, id from public.customers
  union all select 'order', complaint, id from public.work_orders
  union all select 'company', name, id from public.companies;
grant select, insert on _ids to public;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.fleet_cars (company_id, plate, make, model, year, description)
     values (public.current_company_id(), '777AUD', 'Audi', 'A4 Avant', 2006, 'automaat, diisel') $$,
  'owner adds a rental car'
);
insert into _ids select 'car', make, id from public.fleet_cars;

-- 3 days × 25 € = 75 €
select lives_ok(
  $$ insert into public.rentals (company_id, car_id, customer_id, starts_at, ends_at, daily_price_cents, deposit_cents)
     values (public.current_company_id(), (select id from _ids where name = 'Audi'), (select id from _ids where name = 'Jaan Tamm'),
             '2026-12-14 09:00+02', '2026-12-17 09:00+02', 2500, 20000) $$,
  'owner books the car'
);
select is((select total_cents from public.rentals), 7500, 'price is days × daily price');
select is((select days from public.rentals), 3, 'three days');

select throws_ok(
  $$ insert into public.rentals (company_id, car_id, customer_id, starts_at, ends_at, daily_price_cents)
     values (public.current_company_id(), (select id from _ids where name = 'Audi'), (select id from _ids where name = 'Other'),
             '2026-12-16 09:00+02', '2026-12-18 09:00+02', 2500) $$,
  '23P01', null,
  'car cannot be booked twice for the same time'
);
select throws_ok(
  $$ insert into public.rentals (company_id, car_id, starts_at, ends_at, daily_price_cents)
     values (public.current_company_id(), (select id from _ids where name = 'Audi'), '2027-01-10 09:00+02', '2027-01-11 09:00+02', 2500) $$,
  '23514', null,
  'booking needs a customer'
);
select throws_ok(
  $$ update public.rentals set status = 'active' $$,
  '23514', null,
  'rental car is not handed over without confirmed conditions'
);
select lives_ok(
  $$ update public.rentals set status = 'active', conditions_confirmed = true, mileage_out = 300000 $$,
  'handed over after confirming conditions'
);
select is((select deposit_status from public.rentals), 'held', 'deposit is held');
select lives_ok(
  $$ update public.rentals set status = 'returned', mileage_in = 300450, deposit_status = 'returned' $$,
  'car returned'
);
select isnt((select returned_at from public.rentals), null, 'return time set');
select throws_ok(
  $$ update public.rentals set mileage_in = 100 $$,
  '23514', null,
  'mileage in cannot be lower than out'
);

-- Replacement car for a repair: other customer's order is rejected
select throws_ok(
  $$ insert into public.rentals (company_id, car_id, customer_id, work_order_id, kind, starts_at, ends_at, daily_price_cents)
     values (public.current_company_id(), (select id from _ids where name = 'Audi'), (select id from _ids where name = 'Other'),
             (select id from _ids where name = 'repair'), 'replacement', '2027-02-01 09:00+02', '2027-02-02 09:00+02', 3000) $$,
  '23514', null,
  'replacement car must match the order''s customer'
);
select lives_ok(
  $$ insert into public.rentals (company_id, car_id, customer_id, work_order_id, kind, status, starts_at, ends_at, daily_price_cents)
     values (public.current_company_id(), (select id from _ids where name = 'Audi'), (select id from _ids where name = 'Jaan Tamm'),
             (select id from _ids where name = 'repair'), 'replacement', 'active', '2027-02-01 09:00+02', '2027-02-02 09:00+02', 3000) $$,
  'replacement car handed over without rental checks'
);

-- Mechanic
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is_empty($$ select * from public.rentals $$, 'mechanic does not see rentals');
select is_empty($$ select * from public.fleet_cars $$, 'mechanic does not see the fleet');

-- Owner B
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is_empty($$ select * from public.rentals $$, 'owner B sees no Garage A rentals');
select throws_ok(
  $$ insert into public.fleet_cars (company_id, make) values ((select id from _ids where name = 'Garage A'), 'Hack') $$,
  '42501', null,
  'owner B cannot add cars to Garage A'
);

-- GDPR: customer deleted → rental stays (money), customer link cleared
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
delete from public.customers where name = 'Jaan Tamm';
select is((select count(*) from public.rentals where customer_id is null)::int, 2, 'rentals stay anonymous after customer delete');
select throws_ok($$ delete from public.fleet_cars $$, '23503', null, 'car with rentals cannot be deleted (deactivate instead)');

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select * from public.rentals $$, '42501', null, 'anon cannot read rentals');

reset role;
select * from finish();
rollback;
