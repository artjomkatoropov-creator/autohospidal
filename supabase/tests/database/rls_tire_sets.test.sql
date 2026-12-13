-- Tire hotel tests.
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
insert into public.customers (company_id, name, phone)
select id, 'Jaan Tamm', '+372 5123 4567' from public.companies where name = 'Garage A';
insert into public.customers (company_id, name)
select id, 'Other' from public.companies where name = 'Garage A';
insert into public.vehicles (company_id, customer_id, plate, make)
select company_id, id, '123ABC', 'Toyota' from public.customers where name = 'Jaan Tamm';
insert into public.vehicles (company_id, customer_id, plate, make)
select company_id, id, '999ZZZ', 'Audi' from public.customers where name = 'Other';

create temp table _ids as
  select 'customer' as kind, name, id from public.customers
  union all select 'vehicle', plate, id from public.vehicles
  union all select 'company', name, id from public.companies;
grant select on _ids to public;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.tire_sets (company_id, customer_id, vehicle_id, season, brand, size, with_rims, tread_mm, location)
     values (public.current_company_id(), (select id from _ids where name = 'Jaan Tamm'), (select id from _ids where name = '123ABC'),
             'winter_studded', 'Nokian', '205/55 R16', true, 7.5, ' a-12 ') $$,
  'owner stores a set'
);
select is((select location from public.tire_sets), 'A-12', 'storage place is normalized');
select isnt((select stored_at from public.tire_sets), null, 'stored time is set');

select throws_ok(
  $$ insert into public.tire_sets (company_id, customer_id, season, location)
     values (public.current_company_id(), (select id from _ids where name = 'Other'), 'summer', 'A-12') $$,
  '23505', null,
  'one storage place holds one set'
);
select throws_ok(
  $$ insert into public.tire_sets (company_id, customer_id, season)
     values (public.current_company_id(), (select id from _ids where name = 'Other'), 'summer') $$,
  '23514', null,
  'stored set needs a place'
);
select throws_ok(
  $$ insert into public.tire_sets (company_id, customer_id, vehicle_id, season, location)
     values (public.current_company_id(), (select id from _ids where name = 'Jaan Tamm'), (select id from _ids where name = '999ZZZ'), 'summer', 'B-1') $$,
  '23514', null,
  'car must belong to the customer'
);

-- Mechanic moves and returns tyres
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select count(*) from public.tire_sets)::int, 1, 'mechanic sees the tire hotel');
select lives_ok($$ update public.tire_sets set location = 'B-3' $$, 'mechanic moves a set');
select lives_ok($$ update public.tire_sets set status = 'returned' $$, 'mechanic returns a set');
select isnt((select returned_at from public.tire_sets), null, 'return time is set');
select lives_ok(
  $$ insert into public.tire_sets (company_id, customer_id, season, location)
     values (public.current_company_id(), (select id from _ids where name = 'Other'), 'summer', 'B-3') $$,
  'freed place can be used again'
);
select throws_ok($$ update public.tire_sets set stored_at = now() - interval '1 year' $$, '42501', null, 'stored time is not editable');
delete from public.tire_sets;
select is((select count(*) from public.tire_sets)::int, 2, 'mechanic cannot delete sets');

-- Owner B
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is_empty($$ select * from public.tire_sets $$, 'owner B sees nothing of Garage A');
select throws_ok(
  $$ insert into public.tire_sets (company_id, customer_id, season, location)
     values ((select id from _ids where name = 'Garage A'), (select id from _ids where name = 'Jaan Tamm'), 'summer', 'Z-1') $$,
  '42501', null,
  'owner B cannot write into Garage A'
);
update public.tire_sets set location = 'X-1';
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select count(*) from public.tire_sets where location = 'X-1')::int, 0, 'owner B cannot move Garage A sets');

-- Season reminder can be logged
select lives_ok(
  $$ insert into public.notifications (company_id, customer_id, template, channel, recipient, body, status)
     values (public.current_company_id(), (select id from _ids where name = 'Jaan Tamm'), 'tire_season', 'sms', '+372 5123 4567', 'Rehvivahetuse aeg', 'manual') $$,
  'season reminder is logged'
);

-- GDPR
delete from public.customers where name = 'Jaan Tamm';
select is((select count(*) from public.tire_sets)::int, 1, 'sets are deleted with the customer');

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select * from public.tire_sets $$, '42501', null, 'anon cannot read tire sets');

reset role;
select * from finish();
rollback;
