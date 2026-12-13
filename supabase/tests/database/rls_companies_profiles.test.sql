-- RLS tests for companies and profiles.
-- Runs inside a transaction and rolls back: leaves no data behind.
-- Run: supabase test db --remote

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select no_plan();

-- ---------------------------------------------------------------------------
-- Test users (fake, only exist inside this transaction)
--   A  = owner of Garage A
--   B  = owner of Garage B
--   M  = mechanic in Garage A
--   N  = new user without a company
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'owner-a@test.invalid',  'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'owner-b@test.invalid',  'authenticated', 'authenticated'),
  ('cccccccc-0000-4000-8000-000000000003', 'mech-a@test.invalid',   'authenticated', 'authenticated'),
  ('dddddddd-0000-4000-8000-000000000004', 'new-user@test.invalid', 'authenticated', 'authenticated');

-- ---------------------------------------------------------------------------
-- Onboarding through create_company()
-- ---------------------------------------------------------------------------
set local role authenticated;

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
select isnt(public.create_company('Garage A', 'Owner A'), null, 'owner A can create a company');

select throws_ok(
  $$ select public.create_company('Second garage', 'Owner A') $$,
  'P0001', null,
  'a user cannot create a second company'
);

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);
select isnt(public.create_company('Garage B', 'Owner B'), null, 'owner B can create a company');

-- Add a mechanic to Garage A directly (as admin; invitations come later)
reset role;
insert into public.profiles (id, company_id, full_name, role)
select 'cccccccc-0000-4000-8000-000000000003', id, 'Mechanic A', 'mechanic'
from public.companies where name = 'Garage A';

-- ---------------------------------------------------------------------------
-- Owner A: sees only own company and own staff
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);

select results_eq(
  $$ select name from public.companies $$,
  $$ values ('Garage A') $$,
  'owner A sees only Garage A'
);

select is(
  (select count(*) from public.profiles)::int, 2,
  'owner A sees only the 2 people of Garage A'
);

select is(
  (select count(*) from public.profiles where full_name = 'Owner B')::int, 0,
  'owner A does not see staff of Garage B'
);

-- Owner can rename own company
update public.companies set name = 'Garage A Renamed' where name = 'Garage A';
select results_eq(
  $$ select name from public.companies $$,
  $$ values ('Garage A Renamed') $$,
  'owner A can update own company'
);

-- Owner cannot touch Garage B (row is invisible -> 0 rows updated)
update public.companies set name = 'Hacked' where name = 'Garage B';

-- Owner cannot insert profiles or companies directly, nor delete company
select throws_ok(
  $$ insert into public.profiles (id, company_id, full_name, role)
     select 'dddddddd-0000-4000-8000-000000000004', id, 'Intruder', 'owner' from public.companies $$,
  '42501', null,
  'direct insert into profiles is forbidden'
);

select throws_ok(
  $$ insert into public.companies (name) values ('Sneaky garage') $$,
  '42501', null,
  'direct insert into companies is forbidden'
);

select throws_ok(
  $$ delete from public.companies $$,
  '42501', null,
  'deleting companies is forbidden'
);

-- ---------------------------------------------------------------------------
-- Owner B: Garage B was not changed by A
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);

select results_eq(
  $$ select name from public.companies $$,
  $$ values ('Garage B') $$,
  'owner B sees only Garage B, unchanged by owner A'
);

select is(
  (select count(*) from public.profiles)::int, 1,
  'owner B sees only own profile'
);

-- ---------------------------------------------------------------------------
-- Mechanic A: limited rights
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated"}', true);

select throws_ok(
  $$ update public.profiles set role = 'owner'
     where id = 'cccccccc-0000-4000-8000-000000000003' $$,
  '42501', null,
  'mechanic cannot change own role'
);

select throws_ok(
  $$ update public.profiles set company_id = gen_random_uuid()
     where id = 'cccccccc-0000-4000-8000-000000000003' $$,
  '42501', null,
  'mechanic cannot move himself to another company'
);

update public.profiles set full_name = 'Mechanic A (edited)'
where id = 'cccccccc-0000-4000-8000-000000000003';
select is(
  (select full_name from public.profiles where id = 'cccccccc-0000-4000-8000-000000000003'),
  'Mechanic A (edited)',
  'mechanic can change own name'
);

-- Cannot rename a colleague (0 rows updated)
update public.profiles set full_name = 'Renamed by mechanic'
where id = 'aaaaaaaa-0000-4000-8000-000000000001';
select is(
  (select full_name from public.profiles where id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  'Owner A',
  'mechanic cannot change a colleague''s name'
);

-- Cannot rename the company (not owner -> 0 rows updated)
update public.companies set name = 'Mechanic Garage';
select results_eq(
  $$ select name from public.companies $$,
  $$ values ('Garage A Renamed') $$,
  'mechanic cannot update company'
);

-- ---------------------------------------------------------------------------
-- New user without a company sees nothing
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-4000-8000-000000000004","role":"authenticated"}', true);

select is_empty($$ select * from public.companies $$, 'user without company sees no companies');
select is_empty($$ select * from public.profiles $$,  'user without company sees no profiles');

-- ---------------------------------------------------------------------------
-- Anonymous (not logged in) visitor has no access at all
-- ---------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select throws_ok($$ select * from public.companies $$, '42501', null, 'anon cannot read companies');
select throws_ok($$ select * from public.profiles $$,  '42501', null, 'anon cannot read profiles');
select throws_ok(
  $$ select public.create_company('Anon garage', 'Anon') $$,
  '42501', null,
  'anon cannot call create_company'
);

reset role;
select * from finish();
rollback;
