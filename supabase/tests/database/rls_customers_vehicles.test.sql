-- RLS tests for customers and vehicles.
-- Runs inside a transaction and rolls back: leaves no data behind.

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select no_plan();

-- Users: A = owner of Garage A, D = admin in A, M = mechanic in A, B = owner of Garage B
insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'owner-a@test.invalid', 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'owner-b@test.invalid', 'authenticated', 'authenticated'),
  ('cccccccc-0000-4000-8000-000000000003', 'mech-a@test.invalid',  'authenticated', 'authenticated'),
  ('eeeeeeee-0000-4000-8000-000000000005', 'admin-a@test.invalid', 'authenticated', 'authenticated');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
select public.create_company('Garage A', 'Owner A');
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);
select public.create_company('Garage B', 'Owner B');

reset role;
insert into public.profiles (id, company_id, full_name, role)
select 'cccccccc-0000-4000-8000-000000000003', id, 'Mechanic A', 'mechanic' from public.companies where name = 'Garage A';
insert into public.profiles (id, company_id, full_name, role)
select 'eeeeeeee-0000-4000-8000-000000000005', id, 'Admin A', 'admin' from public.companies where name = 'Garage A';

-- Ids visible to every role (RLS hides other companies otherwise).
create temp table _ids (kind text, name text, id uuid, company_id uuid);
insert into _ids select 'company', name, id, id from public.companies;
grant select, insert on _ids to public;

-- ---------------------------------------------------------------------------
-- Owner A: customers and vehicles
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.customers (company_id, name, phone, language, marketing_consent)
     values (public.current_company_id(), 'Jaan Tamm', '+372 5123 4567', 'et', true) $$,
  'owner can add a customer'
);
insert into _ids select 'customer', name, id, company_id from public.customers where name = 'Jaan Tamm';

select isnt(
  (select consent_at from public.customers where name = 'Jaan Tamm'), null,
  'consent date is recorded when consent is given'
);

select lives_ok(
  $$ insert into public.vehicles (company_id, customer_id, plate, make, model, year, vin, mileage_km)
     select company_id, id, '123 abc', 'Toyota', 'Avensis', 2012, 'jtdbt123456789012', 210000
     from _ids where name = 'Jaan Tamm' $$,
  'owner can add a vehicle'
);

select is(
  (select plate || ' ' || vin from public.vehicles),
  '123ABC JTDBT123456789012',
  'plate and VIN are normalized to upper case without spaces'
);

select throws_ok(
  $$ insert into public.vehicles (company_id, customer_id, plate)
     select company_id, id, '123-ABC' from _ids where name = 'Jaan Tamm' $$,
  '23505', null,
  'same plate cannot be added twice in one company'
);

select throws_ok(
  $$ insert into public.vehicles (company_id, customer_id, plate, vin)
     select company_id, id, '555XYZ', 'IOQ12345678901234' from _ids where name = 'Jaan Tamm' $$,
  '23514', null,
  'VIN with I/O/Q is rejected'
);

select throws_ok(
  $$ insert into public.customers (company_id, name, email)
     values (public.current_company_id(), 'Bad Email', 'not-an-email') $$,
  '23514', null,
  'invalid email is rejected'
);

update public.customers set marketing_consent = false where name = 'Jaan Tamm';
select is(
  (select consent_at from public.customers where name = 'Jaan Tamm'), null,
  'consent date is cleared when consent is withdrawn'
);

-- ---------------------------------------------------------------------------
-- Admin A can write
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-4000-8000-000000000005","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.customers (company_id, kind, name, reg_code)
     values (public.current_company_id(), 'company', 'Firma OÜ', '12345678') $$,
  'admin can add a customer'
);

update public.vehicles set mileage_km = 215000 where plate = '123ABC';
select is((select mileage_km from public.vehicles where plate = '123ABC'), 215000, 'admin can update mileage');

-- ---------------------------------------------------------------------------
-- Mechanic A: reads, cannot write
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated"}', true);

select is((select count(*) from public.customers)::int, 2, 'mechanic sees customers of own company');
select is((select count(*) from public.vehicles)::int, 1, 'mechanic sees vehicles of own company');

select throws_ok(
  $$ insert into public.customers (company_id, name) values (public.current_company_id(), 'Mech') $$,
  '42501', null,
  'mechanic cannot add a customer'
);

update public.vehicles set mileage_km = 1;
select is((select mileage_km from public.vehicles where plate = '123ABC'), 215000, 'mechanic cannot change a vehicle');

delete from public.customers;
select is((select count(*) from public.customers)::int, 2, 'mechanic cannot delete customers');

-- ---------------------------------------------------------------------------
-- Owner B: isolation from Garage A
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);

select is_empty($$ select * from public.customers $$, 'owner B does not see customers of Garage A');
select is_empty($$ select * from public.vehicles $$, 'owner B does not see vehicles of Garage A');

select throws_ok(
  $$ insert into public.customers (company_id, name)
     select id, 'Injected' from _ids where kind = 'company' and name = 'Garage A' $$,
  '42501', null,
  'owner B cannot add a customer to Garage A'
);

-- B's own customer, then try to attach a car to A's customer
insert into public.customers (company_id, name) values (public.current_company_id(), 'Customer B');

select throws_ok(
  $$ insert into public.vehicles (company_id, customer_id, plate)
     select public.current_company_id(), id, '999BBB' from _ids where name = 'Jaan Tamm' $$,
  '23503', null,
  'owner B cannot attach a car to a customer of Garage A'
);

delete from public.customers where name = 'Jaan Tamm';
update public.customers set name = 'Hacked' where name = 'Jaan Tamm';

-- ---------------------------------------------------------------------------
-- Owner A: data untouched by B; GDPR delete
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);

select is((select count(*) from public.customers where name = 'Jaan Tamm')::int, 1, 'owner B could not delete or rename A''s customer');

select throws_ok(
  $$ update public.customers set company_id = gen_random_uuid() $$,
  '42501', null,
  'company_id cannot be changed'
);

select lives_ok($$ delete from public.customers where name = 'Jaan Tamm' $$, 'owner can delete a customer');
select is_empty($$ select * from public.vehicles $$, 'deleting a customer deletes their vehicles');

-- ---------------------------------------------------------------------------
-- Anonymous visitor
-- ---------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select * from public.customers $$, '42501', null, 'anon cannot read customers');
select throws_ok($$ select * from public.vehicles $$, '42501', null, 'anon cannot read vehicles');

reset role;
select * from finish();
rollback;
