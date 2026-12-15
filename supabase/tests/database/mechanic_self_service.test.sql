-- Mechanics mark arrivals and take free orders themselves.
-- Runs inside a transaction and rolls back: leaves no data behind.

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select no_plan();

insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'owner-a@test.invalid', 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'owner-b@test.invalid', 'authenticated', 'authenticated'),
  ('cccccccc-0000-4000-8000-000000000003', 'mech1@test.invalid',   'authenticated', 'authenticated'),
  ('dddddddd-0000-4000-8000-000000000004', 'mech2@test.invalid',   'authenticated', 'authenticated'),
  ('eeeeeeee-0000-4000-8000-000000000005', 'admin@test.invalid',   'authenticated', 'authenticated');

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
insert into public.profiles (id, company_id, full_name, role)
select 'eeeeeeee-0000-4000-8000-000000000005', id, 'Admin A', 'admin' from public.companies where name = 'Garage A';
insert into public.appointments (company_id, contact_name, contact_phone, title, starts_at, ends_at)
select id, 'Alina', '+372 5555 0000', 'Unassigned', '2030-01-07 10:00+02', '2030-01-07 11:00+02' from public.companies where name = 'Garage A';
insert into public.appointments (company_id, contact_name, title, starts_at, ends_at, assigned_to)
select id, 'Booked for two', 'For Mech Two', '2030-01-07 12:00+02', '2030-01-07 13:00+02', 'dddddddd-0000-4000-8000-000000000004' from public.companies where name = 'Garage A';
insert into public.appointments (company_id, contact_name, title, starts_at, ends_at)
select id, 'No show guy', 'Late', '2030-01-07 14:00+02', '2030-01-07 15:00+02' from public.companies where name = 'Garage A';
insert into public.customers (company_id, name) select id, 'Free customer' from public.companies where name = 'Garage A';
insert into public.work_orders (company_id, customer_id, complaint) select company_id, id, 'FREE ORDER' from public.customers where name = 'Free customer';
insert into public.work_orders (company_id, customer_id, complaint, assigned_to) select company_id, id, 'TWO ORDER', 'dddddddd-0000-4000-8000-000000000004' from public.customers where name = 'Free customer';
insert into public.work_orders (company_id, customer_id, complaint, status) select company_id, id, 'OLD FREE', 'delivered' from public.customers where name = 'Free customer';
insert into public.appointments (company_id, contact_name, title, starts_at, ends_at)
select id, 'Other', 'Garage B booking', '2030-01-07 10:00+02', '2030-01-07 11:00+02' from public.companies where name = 'Garage B';


create temp table _a as select id, title from public.appointments;
grant select on _a to public;
create temp table _w as select id, complaint from public.work_orders;
grant select on _w to public;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated"}', true);

-- Arrivals
select isnt(public.start_work_order_from_appointment((select id from _a where title = 'Unassigned')), null, 'mechanic marks an unassigned customer as arrived');
select is((select w.assigned_to::text from public.work_orders w join public.appointments a on a.work_order_id = w.id where a.title = 'Unassigned'),
  'cccccccc-0000-4000-8000-000000000003', 'the order goes to the mechanic who received the customer');
select is((select status from public.appointments where title = 'Unassigned'), 'arrived', 'booking is arrived');
select is((select count(*) from public.customers where name = 'Alina')::int, 1, 'guest became a customer');
select lives_ok($$ select public.start_work_order_from_appointment((select id from _a where title = 'For Mech Two')) $$, 'mechanic receives a customer booked for a colleague');
reset role;
select is((select w.assigned_to::text from public.work_orders w join public.appointments a on a.work_order_id = w.id where a.title = 'For Mech Two'),
  'dddddddd-0000-4000-8000-000000000004', 'that order stays with the booked mechanic');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated"}', true);

select lives_ok($$ select public.set_appointment_attendance((select id from _a where title = 'Late'), 'no_show') $$, 'mechanic marks no-show');
select is((select status from public.appointments where title = 'Late'), 'no_show', 'booking is no-show');
select throws_ok($$ select public.set_appointment_attendance((select id from _a where title = 'Late'), 'cancelled') $$, '22023', null, 'mechanic cannot cancel');
select throws_ok($$ select public.start_work_order_from_appointment((select id from _a where title = 'Late')) $$, '22023', null, 'no-show booking cannot become an order');
select lives_ok($$ select public.set_appointment_attendance((select id from _a where title = 'Late'), 'scheduled') $$, 'mechanic undoes no-show');

-- Free orders
select is((select count(*) from public.work_orders where complaint = 'FREE ORDER')::int, 1, 'mechanic sees a free open order');
select is((select count(*) from public.work_orders where complaint = 'TWO ORDER')::int, 0, 'but not a colleague''s order');
select is((select count(*) from public.work_orders where complaint = 'OLD FREE')::int, 0, 'nor old delivered orders without mechanic');
update public.work_orders set complaint = 'hacked' where complaint = 'FREE ORDER';
select is((select count(*) from public.work_orders where complaint = 'FREE ORDER')::int, 1, 'cannot edit a free order before taking it');
select lives_ok($$ select public.take_work_order((select id from _w where complaint = 'FREE ORDER')) $$, 'mechanic takes the free order');
select is((select assigned_to::text from public.work_orders where complaint = 'FREE ORDER'), 'cccccccc-0000-4000-8000-000000000003', 'it is mine now');
select throws_ok($$ select public.take_work_order((select id from _w where complaint = 'TWO ORDER')) $$, 'P0002', null, 'cannot take a colleague''s order');

select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is((select count(*) from public.work_orders where complaint = 'FREE ORDER')::int, 0, 'taken order disappears for others');
select throws_ok($$ select public.take_work_order((select id from _w where complaint = 'FREE ORDER')) $$, 'P0002', null, 'cannot take an order twice');

-- Other company
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);
select throws_ok($$ select public.start_work_order_from_appointment((select id from _a where title = 'Late')) $$, '42501', null, 'other company cannot mark arrivals');
select throws_ok($$ select public.set_appointment_attendance((select id from _a where title = 'Late'), 'no_show') $$, 'P0002', null, 'other company cannot mark no-show');
select is((select count(*) from public.work_orders where complaint like '%ORDER%')::int, 0, 'other company sees no orders of A');
select throws_ok($$ select public.take_work_order((select id from _w where complaint = 'TWO ORDER')) $$, 'P0002', null, 'other company cannot take orders');

select * from finish();
rollback;
