-- RLS and rules tests for appointments.
-- Runs inside a transaction and rolls back: leaves no data behind.

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select no_plan();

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
insert into public.customers (company_id, name) select id, 'Jaan Tamm' from public.companies where name = 'Garage A';
insert into public.vehicles (company_id, customer_id, plate, make, model)
select company_id, id, '123ABC', 'Toyota', 'Avensis' from public.customers where name = 'Jaan Tamm';

create temp table _ids as
  select 'company' as kind, name, id from public.companies
  union all select 'customer', name, id from public.customers
  union all select 'vehicle', plate, id from public.vehicles;
grant select, insert on _ids to public;

-- ---------------------------------------------------------------------------
-- Owner A books
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.appointments (company_id, customer_id, vehicle_id, assigned_to, title, starts_at, ends_at)
     values (public.current_company_id(), (select id from _ids where name = 'Jaan Tamm'), (select id from _ids where name = '123ABC'),
             'cccccccc-0000-4000-8000-000000000003', 'Diagnostika', '2030-01-07 09:00+02', '2030-01-07 10:00+02') $$,
  'owner can book a known customer'
);

select lives_ok(
  $$ insert into public.appointments (company_id, contact_name, contact_phone, assigned_to, title, starts_at, ends_at)
     values (public.current_company_id(), 'Uus Helistaja', '+372 5555 5555',
             'cccccccc-0000-4000-8000-000000000003', 'Rehvivahetus', '2030-01-07 10:00+02', '2030-01-07 11:00+02') $$,
  'owner can book a first-time caller right after the previous booking'
);

select throws_ok(
  $$ insert into public.appointments (company_id, contact_name, assigned_to, starts_at, ends_at)
     values (public.current_company_id(), 'Overlap', 'cccccccc-0000-4000-8000-000000000003',
             '2030-01-07 09:30+02', '2030-01-07 10:30+02') $$,
  '23P01', null,
  'a mechanic cannot be booked twice at the same time'
);

select lives_ok(
  $$ insert into public.appointments (company_id, contact_name, assigned_to, starts_at, ends_at)
     values (public.current_company_id(), 'Other mechanic', 'dddddddd-0000-4000-8000-000000000004',
             '2030-01-07 09:30+02', '2030-01-07 10:30+02') $$,
  'another mechanic can take the same time'
);

select throws_ok(
  $$ insert into public.appointments (company_id, contact_name, starts_at, ends_at)
     values (public.current_company_id(), 'Backwards', '2030-01-07 10:00+02', '2030-01-07 09:00+02') $$,
  '23514', null,
  'end must be after start'
);

select throws_ok(
  $$ insert into public.appointments (company_id, starts_at, ends_at)
     values (public.current_company_id(), '2030-01-07 12:00+02', '2030-01-07 13:00+02') $$,
  '23514', null,
  'a booking needs a customer or a contact name'
);

-- cancelled booking frees the slot
update public.appointments set status = 'cancelled' where contact_name = 'Other mechanic';
select lives_ok(
  $$ insert into public.appointments (company_id, contact_name, assigned_to, starts_at, ends_at)
     values (public.current_company_id(), 'After cancel', 'dddddddd-0000-4000-8000-000000000004',
             '2030-01-07 09:30+02', '2030-01-07 10:30+02') $$,
  'a cancelled booking frees the time'
);

-- ---------------------------------------------------------------------------
-- Mechanics
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated"}', true);
-- since step 21 every staff member sees the whole calendar of the own company
select is((select count(*) from public.appointments)::int,
  (select count(*) from public.appointments a where a.company_id = public.current_company_id())::int,
  'mechanic sees all bookings of the own company');
select is((select count(*) from public.appointments where company_id <> public.current_company_id())::int, 0, 'but none of another company');
update public.appointments set title = 'Hacked';
select is((select count(*) from public.appointments where title = 'Hacked')::int, 0, 'mechanic cannot change bookings');
select throws_ok(
  $$ insert into public.appointments (company_id, contact_name, starts_at, ends_at)
     values (public.current_company_id(), 'Mech', '2030-01-08 09:00+02', '2030-01-08 10:00+02') $$,
  '42501', null,
  'mechanic cannot book'
);
select throws_ok(
  $$ select public.start_work_order_from_appointment((select id from public.appointments limit 1)) $$,
  '42501', null,
  'mechanic cannot turn a booking into an order'
);

-- ---------------------------------------------------------------------------
-- Owner B
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is_empty($$ select * from public.appointments $$, 'owner B does not see bookings of Garage A');
select throws_ok(
  $$ insert into public.appointments (company_id, contact_name, starts_at, ends_at)
     select id, 'Injected', '2030-01-08 09:00+02', '2030-01-08 10:00+02' from _ids where name = 'Garage A' $$,
  '42501', null,
  'owner B cannot book into Garage A'
);

-- ---------------------------------------------------------------------------
-- Customer arrived → work order
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);

select isnt(
  public.start_work_order_from_appointment((select id from public.appointments where title = 'Diagnostika')),
  null,
  'booking of a known customer becomes a work order'
);
select results_eq(
  $$ select a.status, o.vehicle_label, o.assigned_to::text, o.complaint
     from public.appointments a join public.work_orders o on o.id = a.work_order_id
     where a.title = 'Diagnostika' $$,
  $$ values ('arrived'::text, 'Toyota Avensis'::text, 'cccccccc-0000-4000-8000-000000000003'::text, 'Diagnostika'::text) $$,
  'order gets customer car, mechanic and booked job; booking is marked arrived'
);

-- as if booked online: email and car typed by the guest
reset role;
insert into public.service_catalog (company_id, name, unit, price_cents, vat_rate)
select company_id, 'Õlivahetus test', 'piece', 5200, 24 from public.appointments where title = 'Rehvivahetus';
update public.appointments set contact_email = 'guest@test.invalid', car_text = 'VW Golf, 555 GGG', source = 'online',
  service_id = (select id from public.service_catalog where name = 'Õlivahetus test')
where title = 'Rehvivahetus';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
select isnt(
  public.start_work_order_from_appointment((select id from public.appointments where title = 'Rehvivahetus')),
  null,
  'booking of a first-time caller becomes a work order'
);
select is(
  (select c.phone from public.appointments a join public.customers c on c.id = a.customer_id where a.title = 'Rehvivahetus'),
  '+372 5555 5555',
  'first-time caller is saved as a customer'
);
select is(
  (select c.email from public.appointments a join public.customers c on c.id = a.customer_id where a.title = 'Rehvivahetus'),
  'guest@test.invalid',
  'guest email goes to the customer card'
);
select is(
  (select o.notes from public.appointments a join public.work_orders o on o.id = a.work_order_id where a.title = 'Rehvivahetus'),
  'VW Golf, 555 GGG',
  'car typed by the guest goes to the order notes'
);
select results_eq(
  $$ select i.name, i.quantity::numeric, i.unit_price_cents, o.total_gross_cents
     from public.appointments a join public.work_orders o on o.id = a.work_order_id
     join public.work_order_items i on i.work_order_id = o.id where a.title = 'Rehvivahetus' $$,
  $$ values ('Õlivahetus test'::text, 1::numeric, 5200, 5200) $$,
  'booked service becomes a priced order line and counts in the total'
);

select lives_ok($$ delete from public.customers where name = 'Jaan Tamm' $$, 'customer can be deleted');
select is((select count(*) from public.appointments where title = 'Diagnostika')::int, 0, 'bookings of a deleted customer are deleted');

-- ---------------------------------------------------------------------------
-- Anonymous visitor
-- ---------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select * from public.appointments $$, '42501', null, 'anon cannot read bookings');

reset role;
select * from finish();
rollback;
