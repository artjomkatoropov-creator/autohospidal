-- RLS and totals tests for work_orders and work_order_items.
-- Runs inside a transaction and rolls back: leaves no data behind.

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select no_plan();

-- A = owner of Garage A, M = mechanic in A (assigned), N = mechanic in A (not assigned), B = owner of Garage B
insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'owner-a@test.invalid', 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'owner-b@test.invalid', 'authenticated', 'authenticated'),
  ('cccccccc-0000-4000-8000-000000000003', 'mech-a@test.invalid',  'authenticated', 'authenticated'),
  ('dddddddd-0000-4000-8000-000000000004', 'mech-n@test.invalid',  'authenticated', 'authenticated');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
select public.create_company('Garage A', 'Owner A');
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);
select public.create_company('Garage B', 'Owner B');

reset role;
insert into public.profiles (id, company_id, full_name, role)
select 'cccccccc-0000-4000-8000-000000000003', id, 'Mechanic A', 'mechanic' from public.companies where name = 'Garage A';
insert into public.profiles (id, company_id, full_name, role)
select 'dddddddd-0000-4000-8000-000000000004', id, 'Mechanic N', 'mechanic' from public.companies where name = 'Garage A';

-- Test data of Garage A (as table owner)
insert into public.customers (company_id, name)
select id, 'Jaan Tamm' from public.companies where name = 'Garage A';
insert into public.customers (company_id, name)
select id, 'Other Customer' from public.companies where name = 'Garage A';
insert into public.vehicles (company_id, customer_id, plate, make, model, year, mileage_km)
select company_id, id, '123ABC', 'Toyota', 'Avensis', 2012, 200000 from public.customers where name = 'Jaan Tamm';

create temp table _ids as
  select 'company' as kind, name, id from public.companies
  union all select 'customer', name, id from public.customers
  union all select 'vehicle', plate, id from public.vehicles;
grant select, insert on _ids to public;

-- ---------------------------------------------------------------------------
-- Owner A creates orders
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.work_orders (company_id, customer_id, vehicle_id, assigned_to, mileage_km, complaint)
     select public.current_company_id(),
            (select id from _ids where name = 'Jaan Tamm'),
            (select id from _ids where name = '123ABC'),
            'cccccccc-0000-4000-8000-000000000003', 210000, 'Kolin eest' $$,
  'owner can create an order'
);
insert into _ids select 'order', 'first', id from public.work_orders;

select is((select number from public.work_orders), 1, 'first order gets number 1');
select is(
  (select number_year from public.work_orders),
  extract(year from now() at time zone 'Europe/Tallinn')::integer,
  'order number year is the current year'
);
select is((select vehicle_label from public.work_orders), 'Toyota Avensis 2012', 'car snapshot is saved');
select is((select mileage_km from public.vehicles), 210000, 'intake mileage updates the car');

insert into public.work_orders (company_id, customer_id) values (public.current_company_id(), (select id from _ids where name = 'Other Customer'));
select is((select max(number) from public.work_orders), 2, 'second order gets number 2');

select throws_ok(
  $$ insert into public.work_orders (company_id, customer_id, vehicle_id)
     select public.current_company_id(),
            (select id from _ids where name = 'Other Customer'),
            (select id from _ids where name = '123ABC') $$,
  '23514', null,
  'car of another customer is rejected'
);

select throws_ok(
  $$ insert into public.work_orders (company_id, customer_id, total_gross_cents)
     values (public.current_company_id(), (select id from _ids where name = 'Jaan Tamm'), 1) $$,
  '42501', null,
  'totals cannot be written directly'
);

-- ---------------------------------------------------------------------------
-- Lines and totals
-- ---------------------------------------------------------------------------
insert into public.work_order_items (company_id, work_order_id, type, name, unit, quantity, unit_price_cents)
select public.current_company_id(), id, 'service', 'Lukksepatööd', 'hour', 1.5, 5200 from _ids where name = 'first';
insert into public.work_order_items (company_id, work_order_id, type, name, quantity, unit_price_cents)
select public.current_company_id(), id, 'part', 'Õlifilter', 1, 1240 from _ids where name = 'first';

-- 1.5 * 52.00 + 12.40 = 90.40 gross; net = 90.40 / 1.24 = 72.90; VAT 17.50
select results_eq(
  $$ select total_gross_cents, total_net_cents, total_vat_cents from public.work_orders o join _ids i on i.id = o.id and i.name = 'first' $$,
  $$ values (9040, 7290, 1750) $$,
  'totals are calculated from lines (with and without VAT)'
);

update public.work_order_items set quantity = 2 where name = 'Lukksepatööd';
select is(
  (select total_gross_cents from public.work_orders o join _ids i on i.id = o.id and i.name = 'first'),
  11640,
  'totals follow line changes'
);

select throws_ok(
  $$ update public.work_orders set total_gross_cents = 1 $$,
  '42501', null,
  'totals cannot be changed directly'
);

select throws_ok(
  $$ update public.work_orders set number = 99 $$,
  '42501', null,
  'order number cannot be changed'
);

-- ---------------------------------------------------------------------------
-- Assigned mechanic
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated"}', true);

-- own order + the free (unassigned) one; since the self-service step free orders are visible to all staff
select is((select count(*) from public.work_orders)::int, 2, 'mechanic sees own and free orders');
select is((select count(*) from public.work_orders where assigned_to is not null and assigned_to <> auth.uid())::int, 0, 'mechanic sees no colleague''s orders');
select is((select count(*) from public.work_order_items)::int, 2, 'mechanic sees lines of own order');

select lives_ok(
  $$ update public.work_orders set status = 'in_progress', notes = 'Vahetatud' $$,
  'mechanic can change status and notes'
);

select lives_ok(
  $$ insert into public.work_order_items (company_id, work_order_id, type, name, quantity, unit_price_cents)
     select public.current_company_id(), id, 'part', 'Mootoriõli 5W30', 4.5, 1500 from _ids where name = 'first' $$,
  'mechanic can add a part to own order'
);

select throws_ok(
  $$ update public.work_orders set assigned_to = 'dddddddd-0000-4000-8000-000000000004' $$,
  '42501', null,
  'mechanic cannot reassign the order'
);

select throws_ok(
  $$ insert into public.work_orders (company_id, customer_id)
     values (public.current_company_id(), (select id from _ids where name = 'Jaan Tamm')) $$,
  '42501', null,
  'mechanic cannot create orders'
);

delete from public.work_orders;
select is((select count(*) from public.work_orders)::int, 2, 'mechanic cannot delete orders');

-- ---------------------------------------------------------------------------
-- Not assigned mechanic
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-4000-8000-000000000004","role":"authenticated"}', true);

select is_empty($$ select * from public.work_orders where assigned_to is not null $$, 'other mechanic does not see the assigned order');
select is_empty($$ select * from public.work_order_items $$, 'other mechanic does not see the lines');
select throws_ok(
  $$ insert into public.work_order_items (company_id, work_order_id, type, name, quantity, unit_price_cents)
     select public.current_company_id(), id, 'part', 'Injected', 1, 1 from _ids where name = 'first' $$,
  '42501', null,
  'other mechanic cannot add lines'
);

-- ---------------------------------------------------------------------------
-- Owner B
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);

select is_empty($$ select * from public.work_orders $$, 'owner B does not see orders of Garage A');
select is_empty($$ select * from public.work_order_items $$, 'owner B does not see lines of Garage A');
select throws_ok(
  $$ insert into public.work_order_items (company_id, work_order_id, type, name, quantity, unit_price_cents)
     select public.current_company_id(), id, 'part', 'Injected', 1, 1 from _ids where name = 'first' $$,
  '42501', null,
  'owner B cannot add lines to an order of Garage A'
);
select throws_ok(
  $$ insert into public.work_orders (company_id, customer_id)
     select public.current_company_id(), id from _ids where name = 'Jaan Tamm' $$,
  '23503', null,
  'owner B cannot create an order for a customer of Garage A'
);

-- ---------------------------------------------------------------------------
-- Delivered orders are locked; delete rules; GDPR
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);

update public.work_orders set status = 'delivered' where id = (select id from _ids where name = 'first');
select isnt(
  (select delivered_at from public.work_orders where id = (select id from _ids where name = 'first')), null,
  'delivery time is recorded'
);

select throws_ok(
  $$ insert into public.work_order_items (company_id, work_order_id, type, name, quantity, unit_price_cents)
     select public.current_company_id(), id, 'part', 'Late part', 1, 100 from _ids where name = 'first' $$,
  '42501', null,
  'lines of a delivered order cannot be changed'
);

delete from public.work_orders where id = (select id from _ids where name = 'first');
select is((select count(*) from public.work_orders where id = (select id from _ids where name = 'first'))::int, 1,
  'a delivered order cannot be deleted');

select lives_ok(
  $$ delete from public.work_orders where status = 'accepted' $$,
  'owner can delete an order that is still accepted'
);

select lives_ok($$ delete from public.customers where name = 'Jaan Tamm' $$, 'customer with orders can be deleted (GDPR)');
select results_eq(
  $$ select customer_id, vehicle_id, vehicle_label, total_gross_cents from public.work_orders $$,
  $$ values (null::uuid, null::uuid, 'Toyota Avensis 2012'::text, 18390) $$,
  'order stays without customer and plate, with car model and totals'
);

-- ---------------------------------------------------------------------------
-- Anonymous visitor
-- ---------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select * from public.work_orders $$, '42501', null, 'anon cannot read orders');
select throws_ok($$ select * from public.work_order_items $$, '42501', null, 'anon cannot read lines');

reset role;
select * from finish();
rollback;
