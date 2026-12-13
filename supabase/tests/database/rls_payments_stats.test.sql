-- Payments, debts and statistics tests.
-- Runs inside a transaction and rolls back: leaves no data behind.

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select no_plan();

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
insert into public.customers (company_id, name, kind)
select id, 'Jaan Tamm', 'person' from public.companies where name = 'Garage A';
insert into public.customers (company_id, name, kind)
select id, 'Firma OÜ', 'company' from public.companies where name = 'Garage A';

-- Order 1: person, assigned to mechanic, 2 lines = 100.00 €
insert into public.work_orders (company_id, customer_id, assigned_to, complaint)
select company_id, id, 'cccccccc-0000-4000-8000-000000000003', 'one' from public.customers where name = 'Jaan Tamm';
-- Order 2: company customer, 50.00 €
insert into public.work_orders (company_id, customer_id, complaint)
select company_id, id, 'two' from public.customers where name = 'Firma OÜ';
-- Order 3: open (not delivered), 30.00 €
insert into public.work_orders (company_id, customer_id, complaint)
select company_id, id, 'three' from public.customers where name = 'Jaan Tamm';

insert into public.work_order_items (company_id, work_order_id, type, name, unit, quantity, unit_price_cents, vat_rate)
select company_id, id, 'service', 'Diagnostika', 'hour', 1, 6000, 24 from public.work_orders where complaint = 'one'
union all
select company_id, id, 'part', 'Filter', 'piece', 2, 2000, 24 from public.work_orders where complaint = 'one'
union all
select company_id, id, 'service', 'Diagnostika', 'hour', 1, 5000, 24 from public.work_orders where complaint = 'two'
union all
select company_id, id, 'service', 'Õlivahetus', 'piece', 1, 3000, 24 from public.work_orders where complaint = 'three';

update public.work_orders set status = 'delivered' where complaint in ('one', 'two');

create temp table _o as select complaint, id from public.work_orders;
grant select on _o to public;

-- ---------------------------------------------------------------------------
select is((select due_date from public.work_orders where complaint = 'one'),
          (now() at time zone 'Europe/Tallinn')::date,
          'person: payment due on delivery day');
select is((select due_date from public.work_orders where complaint = 'two'),
          (now() at time zone 'Europe/Tallinn')::date + 14,
          'company customer: payment due in 14 days');

set local role authenticated;

-- Owner statistics
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
create temp table _s as select public.company_stats(current_date - 1, current_date + 1) s;
select is((select (s->>'revenue_gross')::int from _s), 15000, 'revenue counts delivered orders only');
select is((select (s->>'orders')::int from _s), 2, 'two delivered orders');
select is((select (s->>'avg_check')::int from _s), 7500, 'average check');
select is((select (s->>'parts_gross')::int from _s), 4000, 'parts revenue');
select is((select (s->>'services_gross')::int from _s), 11000, 'services revenue');
select is((select (s->>'debt_gross')::int from _s), 15000, 'both delivered orders are unpaid');
select is((select (s->>'open_orders')::int from _s), 1, 'one open order');
select is((select s->'top_services'->0->>'name' from _s), 'Diagnostika', 'top service');
select is((select (s->'by_mechanic'->0->>'gross')::int from _s), 10000, 'mechanic revenue');
select throws_ok($$ select public.company_stats(current_date, current_date - 5) $$, '22023', null, 'invalid period rejected');

-- Admin marks order 1 paid
select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-4000-8000-000000000005","role":"authenticated"}', true);
select throws_ok($$ select public.company_stats(current_date, current_date) $$, '42501', null, 'admin does not see statistics');
select throws_ok(
  $$ update public.work_orders set paid_at = now() where id = (select id from _o where complaint = 'one') $$,
  '23514', null, 'payment needs a method');
select throws_ok(
  $$ update public.work_orders set paid_at = now() + interval '2 days', payment_method = 'cash'
     where id = (select id from _o where complaint = 'one') $$,
  '23514', null, 'payment date cannot be in the future');
select lives_ok(
  $$ update public.work_orders set paid_at = now(), payment_method = 'card' where id = (select id from _o where complaint = 'one') $$,
  'admin marks an order paid');
select lives_ok(
  $$ update public.work_orders set reminded_at = now(), payment_note = 'Lubas reedel maksta'
     where id = (select id from _o where complaint = 'two') $$,
  'admin logs a payment reminder');

-- Mechanic
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated"}', true);
select throws_ok($$ select public.company_stats(current_date, current_date) $$, '42501', null, 'mechanic does not see statistics');
select throws_ok(
  $$ update public.work_orders set paid_at = null where id = (select id from _o where complaint = 'one') $$,
  '42501', null, 'mechanic cannot change payment');

-- Owner again: debt is now only order 2, paid today = order 1
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((public.company_stats(current_date - 1, current_date + 1)->>'debt_gross')::int, 5000, 'paid order leaves the debt list');
select is((public.company_stats(current_date - 1, current_date + 1)->>'paid_gross')::int, 10000, 'money received in period');
select lives_ok(
  $$ update public.work_orders set paid_at = null where id = (select id from _o where complaint = 'one') $$,
  'owner can undo a payment');
select is((select payment_method from public.work_orders where complaint = 'one'), null, 'undo clears the method');

-- Owner B sees zeros, not Garage A
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((public.company_stats(current_date - 1, current_date + 1)->>'revenue_gross')::int, 0, 'owner B sees nothing of Garage A');
select is((public.company_stats(current_date - 1, current_date + 1)->>'debt_count')::int, 0, 'owner B sees no Garage A debts');

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select public.company_stats(current_date, current_date) $$, '42501', null, 'anon cannot run statistics');

reset role;
select * from finish();
rollback;
