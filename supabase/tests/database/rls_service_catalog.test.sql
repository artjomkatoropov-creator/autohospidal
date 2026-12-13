-- RLS tests for service_catalog.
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

-- Company ids visible to every role (RLS hides other companies otherwise).
create temp table _company_ids as select id, name from public.companies;
grant select on _company_ids to public;

-- ---------------------------------------------------------------------------
-- Owner A and admin A can add services
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.service_catalog (company_id, name, category, unit, price_cents)
     values (public.current_company_id(), 'Diagnostika', 'diagnostics', 'piece', 3000) $$,
  'owner can add a service'
);

select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-4000-8000-000000000005","role":"authenticated"}', true);
select lives_ok(
  $$ insert into public.service_catalog (company_id, name, category, unit, price_cents)
     values (public.current_company_id(), 'Lukksepatööd', 'repair', 'hour', 5200) $$,
  'admin can add a service'
);

update public.service_catalog set price_cents = 5500 where name = 'Lukksepatööd';
select is(
  (select price_cents from public.service_catalog where name = 'Lukksepatööd'), 5500,
  'admin can change a price'
);

-- ---------------------------------------------------------------------------
-- Mechanic A: can read, cannot write
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated"}', true);

select is((select count(*) from public.service_catalog)::int, 2, 'mechanic sees the catalog of own company');

select throws_ok(
  $$ insert into public.service_catalog (company_id, name, price_cents)
     values (public.current_company_id(), 'Mechanic service', 100) $$,
  '42501', null,
  'mechanic cannot add a service'
);

update public.service_catalog set price_cents = 1 where name = 'Diagnostika';
select is(
  (select price_cents from public.service_catalog where name = 'Diagnostika'), 3000,
  'mechanic cannot change a price'
);

-- ---------------------------------------------------------------------------
-- Owner B: isolation from Garage A
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);

select is_empty($$ select * from public.service_catalog $$, 'owner B does not see the catalog of Garage A');

select throws_ok(
  $$ insert into public.service_catalog (company_id, name, price_cents)
     select id, 'Injected', 1 from _company_ids where name = 'Garage A' $$,
  '42501', null,
  'owner B cannot add a service to Garage A'
);

update public.service_catalog set price_cents = 1;
select is_empty($$ select * from public.service_catalog $$, 'owner B update touches nothing');

-- ---------------------------------------------------------------------------
-- Owner A cannot move a service to Garage B, cannot delete
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);

select throws_ok(
  $$ update public.service_catalog set company_id = gen_random_uuid() where name = 'Diagnostika' $$,
  '42501', null,
  'company_id cannot be changed'
);

select throws_ok(
  $$ delete from public.service_catalog where name = 'Diagnostika' $$,
  '42501', null,
  'services cannot be deleted (only hidden)'
);

select lives_ok(
  $$ update public.service_catalog set is_active = false where name = 'Diagnostika' $$,
  'owner can hide a service'
);

select results_eq(
  $$ select price_cents from public.service_catalog order by name $$,
  $$ values (3000), (5500) $$,
  'Garage A prices unchanged by mechanic and owner B'
);

-- ---------------------------------------------------------------------------
-- Data checks
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.service_catalog (company_id, name, price_cents)
     values (public.current_company_id(), 'Negative', -1) $$,
  '23514', null,
  'negative price is rejected'
);

select throws_ok(
  $$ insert into public.service_catalog (company_id, name, unit, price_cents)
     values (public.current_company_id(), 'Bad unit', 'litre', 100) $$,
  '23514', null,
  'unknown unit is rejected'
);

select throws_ok(
  $$ insert into public.service_catalog (company_id, name, price_cents)
     values (public.current_company_id(), '   ', 100) $$,
  '23514', null,
  'empty name is rejected'
);

-- ---------------------------------------------------------------------------
-- Anonymous visitor
-- ---------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select * from public.service_catalog $$, '42501', null, 'anon cannot read the catalog');

reset role;
select * from finish();
rollback;
