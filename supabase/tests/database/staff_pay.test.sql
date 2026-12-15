-- Hourly rate and earnings: own numbers, owner sees everyone, no customer prices.
-- Runs inside a transaction and rolls back: leaves no data behind.

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select no_plan();

insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'owner-a@test.invalid', 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'owner-b@test.invalid', 'authenticated', 'authenticated'),
  ('cccccccc-0000-4000-8000-000000000003', 'mech1@test.invalid',   'authenticated', 'authenticated'),
  ('dddddddd-0000-4000-8000-000000000004', 'mech2@test.invalid',   'authenticated', 'authenticated');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
select public.create_company('Garage A', 'Owner A');
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);
select public.create_company('Garage B', 'Owner B');

reset role;
insert into public.profiles (id, company_id, full_name, role)
select 'cccccccc-0000-4000-8000-000000000003', id, 'Mech One', 'mechanic' from public.companies where name = 'Garage A';
insert into public.profiles (id, company_id, full_name, role)
select 'dddddddd-0000-4000-8000-000000000004', id, 'Mech Two', 'mechanic' from public.companies where name = 'Garage A';
insert into public.customers (company_id, name) select id, 'Jaan' from public.companies where name = 'Garage A';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
insert into public.work_orders (company_id, customer_id, assigned_to)
select company_id, id, 'cccccccc-0000-4000-8000-000000000003' from public.customers;
insert into public.work_order_items (company_id, work_order_id, type, name, unit, quantity, unit_price_cents, vat_rate)
select company_id, id, 'service', 'Labour', 'hour', 2.5, 4500, 24 from public.work_orders;
insert into public.work_order_items (company_id, work_order_id, type, name, unit, quantity, unit_price_cents, vat_rate)
select company_id, id, 'service', 'Diagnostics', 'piece', 1, 3000, 24 from public.work_orders;
insert into public.work_order_items (company_id, work_order_id, type, name, unit, quantity, unit_price_cents, vat_rate)
select company_id, id, 'part', 'Filter', 'piece', 1, 1500, 24 from public.work_orders;
update public.work_orders set status = 'delivered';

reset role;
-- Mech One: 8 h two days ago (rate then 10 €), 4 h yesterday (rate from yesterday 12 €)
insert into public.work_shifts (company_id, user_id, started_at, ended_at)
select company_id, 'cccccccc-0000-4000-8000-000000000003',
       (((now() at time zone 'Europe/Tallinn')::date - 2) + time '08:00') at time zone 'Europe/Tallinn',
       (((now() at time zone 'Europe/Tallinn')::date - 2) + time '16:00') at time zone 'Europe/Tallinn'
from public.profiles where id = 'cccccccc-0000-4000-8000-000000000003';
insert into public.work_shifts (company_id, user_id, started_at, ended_at)
select company_id, 'cccccccc-0000-4000-8000-000000000003',
       (((now() at time zone 'Europe/Tallinn')::date - 1) + time '09:00') at time zone 'Europe/Tallinn',
       (((now() at time zone 'Europe/Tallinn')::date - 1) + time '13:00') at time zone 'Europe/Tallinn'
from public.profiles where id = 'cccccccc-0000-4000-8000-000000000003';
insert into public.work_shifts (company_id, user_id, started_at, ended_at)
select company_id, 'dddddddd-0000-4000-8000-000000000004',
       (((now() at time zone 'Europe/Tallinn')::date - 1) + time '09:00') at time zone 'Europe/Tallinn',
       (((now() at time zone 'Europe/Tallinn')::date - 1) + time '10:30') at time zone 'Europe/Tallinn'
from public.profiles where id = 'dddddddd-0000-4000-8000-000000000004';

set local role authenticated;
-- ---------------------------------------------------------------------------
-- Only the owner sets rates
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated"}', true);
select throws_ok($$ select public.set_hourly_rate('cccccccc-0000-4000-8000-000000000003', 99900) $$, '42501', null, 'mechanic cannot set own rate');
select throws_ok($$ insert into public.staff_pay_rates (company_id, user_id, valid_from, hourly_rate_cents) values (public.current_company_id(), auth.uid(), current_date, 99900) $$,
  '42501', null, 'no direct inserts into rates');

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
select lives_ok($$ select public.set_hourly_rate('cccccccc-0000-4000-8000-000000000003', 1000, (now() at time zone 'Europe/Tallinn')::date - 30) $$, 'owner sets 10 €/h');
select lives_ok($$ select public.set_hourly_rate('cccccccc-0000-4000-8000-000000000003', 1200, (now() at time zone 'Europe/Tallinn')::date - 1) $$, 'owner raises to 12 €/h from yesterday');
select lives_ok($$ select public.set_hourly_rate('dddddddd-0000-4000-8000-000000000004', 1500) $$, 'owner sets 15 €/h for Mech Two from today');
select throws_ok($$ select public.set_hourly_rate('cccccccc-0000-4000-8000-000000000003', -5) $$, '23514', null, 'negative rate refused');

-- ---------------------------------------------------------------------------
-- Own earnings
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select count(*) from public.staff_pay_rates)::int, 2, 'mechanic sees only own rates');
create temp table e on commit drop as
  select public.staff_earnings('cccccccc-0000-4000-8000-000000000003', (now() at time zone 'Europe/Tallinn')::date - 7, (now() at time zone 'Europe/Tallinn')::date) as j;
select is((select (j ->> 'minutes')::int from e), 720, '12 hours worked');
select is((select (j ->> 'earned_cents')::int from e), 8000 + 4800, 'old shift at 10 €, new shift at 12 €');
select is((select (j ->> 'rate_cents')::int from e), 1200, 'current rate');
select is((select jsonb_array_length(j -> 'days') from e), 2, 'two working days');
select is((select (j -> 'orders' -> 0 ->> 'work_hours')::numeric from e), 2.5, 'order hours');
select is((select jsonb_array_length(j -> 'orders' -> 0 -> 'works') from e), 2, 'both works listed, part not listed');
select ok((select (j::text) not like '%price%' and (j::text) not like '%total%' from e), 'no customer prices in earnings');

select throws_ok($$ select public.staff_earnings('dddddddd-0000-4000-8000-000000000004', current_date - 7, current_date) $$, '42501', null, 'mechanic cannot see a colleague');
select throws_ok($$ select public.company_payroll(current_date - 7, current_date) $$, '42501', null, 'mechanic cannot see payroll');

-- ---------------------------------------------------------------------------
-- Owner
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select count(*) from public.staff_pay_rates)::int, 3, 'owner sees all rates');
select is((public.staff_earnings('dddddddd-0000-4000-8000-000000000004', (now() at time zone 'Europe/Tallinn')::date - 7, (now() at time zone 'Europe/Tallinn')::date) ->> 'earned_cents')::int,
  0, 'rate from today does not pay yesterday');
create temp table pr on commit drop as
  select public.company_payroll((now() at time zone 'Europe/Tallinn')::date - 7, (now() at time zone 'Europe/Tallinn')::date) as j;
select is((select (x ->> 'earned_cents')::int from pr, jsonb_array_elements(j) x where x ->> 'full_name' = 'Mech One'), 12800, 'payroll: Mech One pay');
select is((select (x ->> 'minutes')::int from pr, jsonb_array_elements(j) x where x ->> 'full_name' = 'Mech Two'), 90, 'payroll: Mech Two hours');

-- ---------------------------------------------------------------------------
-- Other company
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select count(*) from public.staff_pay_rates)::int, 0, 'other company sees no rates');
select throws_ok($$ select public.staff_earnings('cccccccc-0000-4000-8000-000000000003', current_date - 7, current_date) $$, '42501', null, 'other owner cannot read earnings');
select throws_ok($$ select public.set_hourly_rate('cccccccc-0000-4000-8000-000000000003', 5000) $$, '23514', null, 'other owner cannot set my mechanic rate');
select is((select jsonb_array_length(public.company_payroll(current_date - 7, current_date))), 1, 'other payroll lists only own owner');

select * from finish();
rollback;
