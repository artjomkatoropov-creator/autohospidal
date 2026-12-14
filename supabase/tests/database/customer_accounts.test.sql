-- Customer accounts: registration, separation from staff, isolation.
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
insert into public.booking_settings (company_id, enabled, slug) values (public.current_company_id(), false, 'garage-a');
insert into public.customers (company_id, name, email) values (public.current_company_id(), 'Old Jaan', 'jaan@test.invalid');
create temp table _t (staff_token text);
grant select, insert on _t to public;
insert into _t select public.invite_staff('jaan@test.invalid', 'Jaan', 'mechanic');
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated","email":"owner-b@test.invalid"}', true);
select public.create_company('Garage B', 'Owner B');
insert into public.booking_settings (company_id, enabled, slug, accounts_enabled) values (public.current_company_id(), true, 'garage-b', false);

-- Public card
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is(public.public_portal_info('garage-a')->'company'->>'name', 'Garage A', 'visitor sees the company card');
select is((public.public_portal_info('garage-a')->>'accounts_enabled')::boolean, true, 'accounts are on by default');
select throws_ok($$ select public.register_customer('garage-a', 'X', null, 'et', false) $$, '42501', null, 'anon cannot register');

-- Jaan registers
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated","email":"jaan@test.invalid"}', true);
select throws_ok($$ select public.register_customer('garage-a', 'J', null, 'et', false) $$, 'P0001', 'invalid', 'name too short');
select throws_ok($$ select public.register_customer('garage-b', 'Jaan Tamm', null, 'et', false) $$, 'P0001', 'closed', 'company with accounts off refuses');
select lives_ok($$ select public.register_customer('Garage-A', 'Jaan Tamm', '+372 5123 4567', 'ru', true) $$, 'Jaan registers');
select isnt(public.current_customer_id(), null, 'Jaan is a customer now');
select is(public.current_company_id(), null, 'Jaan has no staff company');
select is((select count(*) from public.customer_accounts)::int, 1, 'Jaan sees own account row');
select is(public.my_customer_account()->>'slug', 'garage-a', 'my account knows the cabinet link');
select is(public.my_customer_account()->>'name', 'Jaan Tamm', 'my account shows my name');
select is_empty($$ select id from public.customers $$, 'Jaan cannot read the customers table');
select is_empty($$ select id from public.companies $$, 'Jaan cannot read companies');
select throws_ok($$ select public.register_customer('garage-a', 'Jaan Tamm', null, 'et', false) $$, '23505', null, 'cannot register twice');
select throws_ok($$ select public.create_company('Jaan Garage', 'Jaan') $$, '42501', null, 'customer cannot found a company');
select throws_ok($$ select public.accept_staff_invitation((select staff_token from _t)) $$, '42501', null, 'customer cannot become staff even with an invitation');

-- Mari registers in the same company: separate customer, no history linked by email
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-4000-8000-000000000004","role":"authenticated","email":"mari@test.invalid"}', true);
select lives_ok($$ select public.register_customer('garage-a', 'Mari Mets', null, 'et', false) $$, 'Mari registers');
select is((select count(*) from public.customer_accounts)::int, 1, 'Mari sees only own account row');

-- Owner A
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","email":"owner-a@test.invalid"}', true);
select is((select count(*) from public.customer_accounts)::int, 2, 'owner sees both cabinets');
select is(public.my_customer_account(), null, 'staff has no customer account');
select is((select count(*) from public.customers where name = 'Jaan Tamm' and language = 'ru' and marketing_consent and consent_at is not null)::int, 1, 'new customer row with language and consent');
select is((select count(*) from public.customers c join public.customer_accounts a on a.customer_id = c.id where c.name = 'Old Jaan')::int, 0, 'old record with the same email is NOT linked');
select throws_ok($$ insert into public.customer_accounts (user_id, company_id, customer_id) select 'aaaaaaaa-0000-4000-8000-000000000001', company_id, id from public.customers limit 1 $$, '42501', null, 'staff cannot create accounts directly');

-- GDPR: deleting the customer removes the cabinet link
delete from public.customers where name = 'Mari Mets';
select is((select count(*) from public.customer_accounts)::int, 1, 'deleting a customer removes the account link');

-- Owner B sees nothing
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated","email":"owner-b@test.invalid"}', true);
select is_empty($$ select user_id from public.customer_accounts $$, 'owner B sees no Garage A cabinets');

reset role;
select * from finish();
rollback;
