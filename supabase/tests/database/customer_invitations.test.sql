-- Inviting an existing customer to the cabinet, and customer numbers.
-- Runs inside a transaction and rolls back: leaves no data behind.

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select no_plan();

insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'owner-a@test.invalid', 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'owner-b@test.invalid', 'authenticated', 'authenticated'),
  ('cccccccc-0000-4000-8000-000000000003', 'jaan@test.invalid',    'authenticated', 'authenticated'),
  ('dddddddd-0000-4000-8000-000000000004', 'thief@test.invalid',   'authenticated', 'authenticated'),
  ('eeeeeeee-0000-4000-8000-000000000005', 'mech-a@test.invalid',  'authenticated', 'authenticated');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","email":"owner-a@test.invalid"}', true);
select public.create_company('Garage A', 'Owner A');
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated","email":"owner-b@test.invalid"}', true);
select public.create_company('Garage B', 'Owner B');

reset role;
insert into public.profiles (id, company_id, full_name, role)
select 'eeeeeeee-0000-4000-8000-000000000005', id, 'Mechanic A', 'mechanic' from public.companies where name = 'Garage A';
insert into public.customers (company_id, name, phone)
select id, 'Jaan Tamm', '+372 5123 4567' from public.companies where name = 'Garage A';
insert into public.customers (company_id, name) select id, 'Other' from public.companies where name = 'Garage A';
insert into public.customers (company_id, name) select id, 'B client' from public.companies where name = 'Garage B';
insert into public.work_orders (company_id, customer_id, complaint)
select company_id, id, 'Old repair' from public.customers where name = 'Jaan Tamm';
insert into public.appointments (company_id, contact_name, contact_phone, title, starts_at, ends_at, source)
select id, 'Guest', '+372 5000 0000', 'Online', now() + interval '2 days', now() + interval '2 days 1 hour', 'online'
from public.companies where name = 'Garage A';
create temp table _c as select id, name from public.customers;
grant select on _c to public;
create temp table _t (token text);
grant all on _t to public;

-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","email":"owner-a@test.invalid"}', true);
select throws_ok($$ select public.invite_customer((select id from _c where name = 'Jaan Tamm'), 'jaan@test.invalid') $$,
  'P0001', 'cabinets_off', 'no invitation before cabinets are set up');
insert into public.booking_settings (company_id, enabled, slug) values (public.current_company_id(), true, 'garage-a');

select throws_ok($$ select public.invite_customer((select id from _c where name = 'Jaan Tamm'), 'not-an-email') $$,
  'P0001', 'invalid', 'email is validated');
select throws_ok($$ select public.invite_customer((select id from _c where name = 'B client'), 'x@test.invalid') $$,
  'P0002', null, 'cannot invite a customer of another company');
select lives_ok($$ insert into _t select public.invite_customer((select id from _c where name = 'Jaan Tamm'), 'Jaan@Test.invalid') $$,
  'owner invites Jaan');
select is(length((select token from _t)), 48, 'secret is 48 hex characters');
select is((select count(*) from public.customer_invitations)::int, 1, 'owner sees the invitation');
select throws_ok($$ select token_hash from public.customer_invitations $$, '42501', null, 'hash is never readable');

-- mechanic cannot invite or see invitations
select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-4000-8000-000000000005","role":"authenticated","email":"mech-a@test.invalid"}', true);
select throws_ok($$ select public.invite_customer((select id from _c where name = 'Jaan Tamm'), 'jaan@test.invalid') $$,
  '42501', null, 'mechanic cannot invite');
select is((select count(*) from public.customer_invitations)::int, 0, 'mechanic sees no invitations');
-- other company sees nothing
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated","email":"owner-b@test.invalid"}', true);
select is((select count(*) from public.customer_invitations)::int, 0, 'other company sees no invitations');

-- link info for anyone with the secret
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is(public.customer_invitation_info((select token from _t))->>'status', 'valid', 'link is valid');
select is(public.customer_invitation_info((select token from _t))->>'slug', 'garage-a', 'link knows the cabinet');
select is(public.customer_invitation_info('wrong'), null, 'wrong secret shows nothing');
select throws_ok($$ select public.accept_customer_invitation((select token from _t)) $$, '42501', null, 'anon cannot accept');

-- someone else with the link but another email
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-4000-8000-000000000004","role":"authenticated","email":"thief@test.invalid"}', true);
select throws_ok($$ select public.accept_customer_invitation((select token from _t)) $$, '42501', 'other_email', 'other email cannot take the history');
-- staff member with the right email cannot become a customer
select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-4000-8000-000000000005","role":"authenticated","email":"jaan@test.invalid"}', true);
select throws_ok($$ select public.accept_customer_invitation((select token from _t)) $$, '42501', 'staff account', 'staff login cannot accept');

-- Jaan accepts
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated","email":"jaan@test.invalid"}', true);
select is(public.accept_customer_invitation((select token from _t)), 'garage-a', 'Jaan accepts and gets the cabinet link');
select is(public.my_customer_account()->>'name', 'Jaan Tamm', 'login is linked to the existing customer');
select is(jsonb_array_length(public.my_orders()), 1, 'Jaan sees his old history');
select is(public.my_customer_account()->>'email', 'jaan@test.invalid', 'email filled in from the login');
select throws_ok($$ select public.accept_customer_invitation((select token from _t)) $$, 'P0002', null, 'link works only once');

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","email":"owner-a@test.invalid"}', true);
select throws_ok($$ select public.invite_customer((select id from _c where name = 'Jaan Tamm'), 'jaan@test.invalid') $$,
  'P0001', 'has_account', 'customer with a cabinet needs no invitation');

-- a new invitation revokes the previous open one
select public.invite_customer((select id from _c where name = 'Other'), 'other1@test.invalid');
select public.invite_customer((select id from _c where name = 'Other'), 'other2@test.invalid');
select is((select count(*) from public.customer_invitations where revoked_at is null and accepted_at is null)::int, 1, 'only the newest link stays open');
select lives_ok($$ update public.customer_invitations set revoked_at = now() where accepted_at is null $$, 'owner can revoke');

-- numbers
select is(public.company_customer_stats((now() at time zone 'Europe/Tallinn')::date - 30, (now() at time zone 'Europe/Tallinn')::date)->>'total', '2', 'two customers');
select is(public.company_customer_stats((now() at time zone 'Europe/Tallinn')::date - 30, (now() at time zone 'Europe/Tallinn')::date)->>'with_cabinet', '1', 'one with cabinet');
select is(public.company_customer_stats((now() at time zone 'Europe/Tallinn')::date - 30, (now() at time zone 'Europe/Tallinn')::date)->>'new', '2', 'two new this month');
select is(public.company_customer_stats((now() at time zone 'Europe/Tallinn')::date - 30, (now() at time zone 'Europe/Tallinn')::date)->>'online_bookings', '1', 'one online booking');
select is(public.company_customer_stats((now() at time zone 'Europe/Tallinn')::date - 400, (now() at time zone 'Europe/Tallinn')::date - 300)->>'new', '0', 'none in an old period');
select throws_ok($$ select public.company_customer_stats((now() at time zone 'Europe/Tallinn')::date, (now() at time zone 'Europe/Tallinn')::date - 1) $$, '22023', null, 'period is checked');
select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-4000-8000-000000000005","role":"authenticated","email":"mech-a@test.invalid"}', true);
select throws_ok($$ select public.company_customer_stats((now() at time zone 'Europe/Tallinn')::date - 30, (now() at time zone 'Europe/Tallinn')::date) $$, '42501', null, 'mechanic gets no customer numbers');
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated","email":"owner-b@test.invalid"}', true);
select is(public.company_customer_stats((now() at time zone 'Europe/Tallinn')::date - 30, (now() at time zone 'Europe/Tallinn')::date)->>'with_cabinet', '0', 'other company counts only its own');

reset role;
select * from finish();
rollback;
