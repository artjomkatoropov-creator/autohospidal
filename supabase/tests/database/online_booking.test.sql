-- Online booking tests (public functions, limits, isolation).
-- Runs inside a transaction and rolls back: leaves no data behind.

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select no_plan();

insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'owner-a@test.invalid', 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'owner-b@test.invalid', 'authenticated', 'authenticated');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
select public.create_company('Garage A', 'Owner A');
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);
select public.create_company('Garage B', 'Owner B');

reset role;
insert into public.service_catalog (company_id, name, name_ru, description_ru, category, unit, price_cents, vat_rate, duration_min)
select id, 'Diagnostika', 'Диагностика', 'Поиск неисправностей', 'diagnostics', 'piece', 3000, 24, 60 from public.companies where name = 'Garage A';
insert into public.service_catalog (company_id, name, category, unit, price_cents, vat_rate)
select id, 'Secret', 'other', 'piece', 100, 24 from public.companies where name = 'Garage A';

-- Next Monday (at least 1 day ahead) and the Saturday before it
create temp table _d as select current_date + (8 - extract(isodow from current_date)::int) as monday;
grant select on _d to public;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
select lives_ok(
  $$ insert into public.booking_settings (company_id, enabled, slug, capacity) values (public.current_company_id(), true, 'garage-a', 1) $$,
  'owner turns on online booking'
);
select lives_ok($$ update public.service_catalog set bookable = true where name = 'Diagnostika' $$, 'owner marks a service bookable');
create temp table _svc as select id from public.service_catalog where name = 'Diagnostika';
grant select on _svc to public;

-- ---------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select is(jsonb_array_length(public.public_booking_info('Garage-A')->'services'), 1, 'visitor sees only bookable services');
select is(public.public_booking_info('garage-a')->'company'->>'name', 'Garage A', 'visitor sees the company name');
select is(public.public_booking_info('nope'), null, 'unknown link shows nothing');
select is(public.public_booking_info('garage-a')->'services'->0->>'description_ru', 'Поиск неисправностей', 'visitor sees what the service means');
select ok('09:00' = any (public.public_booking_slots('garage-a', (select id from _svc), (select monday from _d))), 'Monday 09:00 is free');
select ok(not ('22:30' = any (public.public_booking_slots('garage-a', (select id from _svc), (select monday from _d)))), 'a 60 min job cannot start at 22:30');
select is(cardinality(public.public_booking_slots('garage-a', (select id from _svc), (select monday from _d) - 2)), 0, 'no slots on Saturday');
select is(cardinality(public.public_booking_slots('garage-a', (select id from _svc), current_date - 1)), 0, 'no slots in the past');

select throws_ok(
  $$ select public.public_book('garage-a', (select id from _svc), (select monday from _d), '09:00', 'Jaan', '+372 5123 4567', null, null, null, false) $$,
  'P0001', 'consent', 'booking needs consent'
);
select throws_ok(
  $$ select public.public_book('garage-a', (select id from _svc), (select monday from _d), '09:00', 'Jaan', 'call me', null, null, null, true) $$,
  'P0001', 'invalid', 'bad phone is rejected'
);
select is(
  public.public_book('garage-a', (select id from _svc), (select monday from _d), '09:00', 'Jaan Tamm', '+372 5123 4567', 'jaan@example.com', 'Toyota 123ABC', 'Kolin', true)->>'service',
  'Diagnostika', 'visitor books Monday 09:00'
);
select ok(not ('09:00' = any (public.public_booking_slots('garage-a', (select id from _svc), (select monday from _d)))), 'booked slot is no longer offered (capacity 1)');
select throws_ok(
  $$ select public.public_book('garage-a', (select id from _svc), (select monday from _d), '09:30', 'Mari', '+372 5000 0001', null, null, null, true) $$,
  'P0001', 'slot_taken', 'overlapping time is refused'
);
select lives_ok($$ select public.public_book('garage-a', (select id from _svc), (select monday from _d), '10:00', 'Jaan Tamm', '+372 5123 4567', null, null, null, true) $$, 'second booking');
select lives_ok($$ select public.public_book('garage-a', (select id from _svc), (select monday from _d), '11:00', 'Jaan Tamm', '+372 5123 4567', null, null, null, true) $$, 'third booking');
select throws_ok(
  $$ select public.public_book('garage-a', (select id from _svc), (select monday from _d), '12:00', 'Jaan Tamm', '+372 5123 4567', null, null, null, true) $$,
  'P0001', 'rate_limited', 'fourth booking from the same phone in a day is refused'
);
select throws_ok(
  $$ select public.public_book('garage-a', (select id from service_catalog where name = 'Secret'), (select monday from _d), '13:00', 'X Y', '+372 5000 0002', null, null, null, true) $$,
  '42501', null, 'visitor cannot even look up other services'
);
select throws_ok($$ select * from public.appointments $$, '42501', null, 'visitor cannot read bookings');
select throws_ok($$ select * from public.booking_settings $$, '42501', null, 'visitor cannot read settings');

-- Staff side
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select count(*) from public.appointments where source = 'online')::int, 3, 'owner sees the online bookings');
select is((select car_text from public.appointments where starts_at::time is not null and contact_email = 'jaan@example.com'), 'Toyota 123ABC', 'car and email are kept');
update public.booking_settings set enabled = false;

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is_empty($$ select * from public.booking_settings $$, 'owner B cannot see Garage A settings');
select is_empty($$ select * from public.appointments $$, 'owner B cannot see Garage A bookings');

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is(public.public_booking_info('garage-a'), null, 'turned off: page shows nothing');
select throws_ok(
  $$ select public.public_book('garage-a', (select id from _svc), (select monday from _d), '14:00', 'Mari', '+372 5000 0003', null, null, null, true) $$,
  'P0001', 'closed', 'turned off: booking refused'
);

reset role;
select * from finish();
rollback;
