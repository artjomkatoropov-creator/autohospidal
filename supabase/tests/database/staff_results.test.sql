-- Staff results: own numbers, owner sees everyone, nobody else.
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

-- 8 h on the work timer yesterday (written directly: start_shift only starts "now")
reset role;
insert into public.work_shifts (company_id, user_id, started_at, ended_at)
select company_id, 'cccccccc-0000-4000-8000-000000000003', now() - interval '30 hours', now() - interval '22 hours'
from public.profiles where id = 'cccccccc-0000-4000-8000-000000000003';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);

-- Mechanic one: own numbers
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((public.staff_results('cccccccc-0000-4000-8000-000000000003', (now() at time zone 'Europe/Tallinn')::date - 7, (now() at time zone 'Europe/Tallinn')::date)->>'orders_delivered')::int, 1, 'one delivered order');
select is((public.staff_results('cccccccc-0000-4000-8000-000000000003', (now() at time zone 'Europe/Tallinn')::date - 7, (now() at time zone 'Europe/Tallinn')::date)->>'work_hours')::numeric, 2.5, '2.5 work hours');
select is((public.staff_results('cccccccc-0000-4000-8000-000000000003', (now() at time zone 'Europe/Tallinn')::date - 7, (now() at time zone 'Europe/Tallinn')::date)->>'services_done')::int, 2, 'two service lines (parts not counted)');
select is((public.staff_results('cccccccc-0000-4000-8000-000000000003', (now() at time zone 'Europe/Tallinn')::date - 7, (now() at time zone 'Europe/Tallinn')::date)->>'shift_minutes')::int, 480, '8 hours on the work timer');
select is((public.staff_results('cccccccc-0000-4000-8000-000000000003', (now() at time zone 'Europe/Tallinn')::date - 30, (now() at time zone 'Europe/Tallinn')::date - 8)->>'orders_delivered')::int, 0, 'nothing in an earlier period');
select ok(not (public.staff_results('cccccccc-0000-4000-8000-000000000003', (now() at time zone 'Europe/Tallinn')::date - 7, (now() at time zone 'Europe/Tallinn')::date) ? 'total_gross_cents'), 'no money in the result');
select throws_ok($$ select public.staff_results('dddddddd-0000-4000-8000-000000000004', (now() at time zone 'Europe/Tallinn')::date - 7, (now() at time zone 'Europe/Tallinn')::date) $$, '42501', null, 'mechanic cannot see a colleague');
select throws_ok($$ select public.staff_results('cccccccc-0000-4000-8000-000000000003', (now() at time zone 'Europe/Tallinn')::date, (now() at time zone 'Europe/Tallinn')::date - 1) $$, '22023', null, 'period must be valid');

-- Owner sees any member of own company
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((public.staff_results('cccccccc-0000-4000-8000-000000000003', (now() at time zone 'Europe/Tallinn')::date - 7, (now() at time zone 'Europe/Tallinn')::date)->>'orders_delivered')::int, 1, 'owner sees mechanic results');

-- Owner B cannot
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);
select throws_ok($$ select public.staff_results('cccccccc-0000-4000-8000-000000000003', (now() at time zone 'Europe/Tallinn')::date - 7, (now() at time zone 'Europe/Tallinn')::date) $$, '42501', null, 'owner B cannot see Garage A staff');

-- Deactivated mechanic sees nothing
reset role;
update public.profiles set is_active = false where id = 'cccccccc-0000-4000-8000-000000000003';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated"}', true);
select throws_ok($$ select public.staff_results('cccccccc-0000-4000-8000-000000000003', (now() at time zone 'Europe/Tallinn')::date - 7, (now() at time zone 'Europe/Tallinn')::date) $$, '42501', null, 'deactivated member gets nothing');

reset role;
select * from finish();
rollback;
