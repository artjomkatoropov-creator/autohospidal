-- Work shifts ("I'm at work" timer) and the shared booking calendar.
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
insert into public.appointments (company_id, contact_name, title, starts_at, ends_at)
select id, 'Alina', 'Unassigned', '2030-01-07 10:00+02', '2030-01-07 11:00+02' from public.companies where name = 'Garage A';
insert into public.appointments (company_id, contact_name, title, starts_at, ends_at)
select id, 'Other', 'Garage B booking', '2030-01-07 10:00+02', '2030-01-07 11:00+02' from public.companies where name = 'Garage B';

-- ---------------------------------------------------------------------------
-- Calendar: a mechanic sees all bookings of the own company, can't change them
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select count(*) from public.appointments)::int, 1, 'mechanic sees an unassigned booking of own company only');
select is((select title from public.appointments), 'Unassigned', 'it is the own company booking');
update public.appointments set title = 'Hacked';
select is((select title from public.appointments), 'Unassigned', 'mechanic cannot change a booking');

-- ---------------------------------------------------------------------------
-- Timer
-- ---------------------------------------------------------------------------
select isnt((select id from public.start_shift()), null, 'mechanic starts the timer');
select is((select id from public.start_shift()), (select id from public.work_shifts where ended_at is null), 'second start returns the same running shift');
select is((select count(*) from public.work_shifts)::int, 1, 'only one running shift');
select throws_ok($$ insert into public.work_shifts (company_id, user_id, started_at) values (public.current_company_id(), auth.uid(), now()) $$,
  '42501', null, 'no direct inserts');
select throws_ok($$ update public.work_shifts set started_at = now() - interval '9 hours' $$, '42501', null, 'no direct edits');

reset role;
update public.work_shifts set started_at = now() - interval '8 hours';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated"}', true);
select isnt((select ended_at from public.stop_shift()), null, 'mechanic stops the timer');
select throws_ok($$ select public.stop_shift() $$, 'P0002', null, 'nothing to stop twice');
select throws_ok($$ select public.save_shift('cccccccc-0000-4000-8000-000000000003', now() - interval '20 hours', now() - interval '10 hours') $$,
  '42501', null, 'mechanic cannot correct shifts');

-- other mechanic and admin do not see it
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is((select count(*) from public.work_shifts)::int, 0, 'another mechanic does not see my shifts');
select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-4000-8000-000000000005","role":"authenticated"}', true);
select is((select count(*) from public.work_shifts)::int, 0, 'admin does not see shifts');
select throws_ok($$ select public.delete_shift((select id from public.work_shifts limit 1)) $$, '42501', null, 'admin cannot delete shifts');

-- a forgotten timer (> 24 h) can't be stopped by the mechanic, only fixed by the owner
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-4000-8000-000000000004","role":"authenticated"}', true);
select public.start_shift();
reset role;
update public.work_shifts set started_at = now() - interval '30 hours' where user_id = 'dddddddd-0000-4000-8000-000000000004';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-4000-8000-000000000004","role":"authenticated"}', true);
select throws_ok($$ select public.stop_shift() $$, '22023', null, 'forgotten timer needs the owner');

-- ---------------------------------------------------------------------------
-- Owner sees and corrects
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select count(*) from public.work_shifts)::int, 2, 'owner sees all shifts of the company');
select lives_ok($$ select public.save_shift('dddddddd-0000-4000-8000-000000000004',
    now() - interval '30 hours', now() - interval '21 hours', 'unustas peatada',
    (select id from public.work_shifts where ended_at is null)) $$, 'owner closes a forgotten timer');
select is((select edited_by::text from public.work_shifts where user_id = 'dddddddd-0000-4000-8000-000000000004'),
  'aaaaaaaa-0000-4000-8000-000000000001', 'correction remembers who made it');
select lives_ok($$ select public.save_shift('cccccccc-0000-4000-8000-000000000003', now() - interval '50 hours', now() - interval '42 hours', 'paberil') $$,
  'owner adds a missing shift');
select throws_ok($$ select public.save_shift('cccccccc-0000-4000-8000-000000000003', now() - interval '40 hours', now() - interval '10 hours') $$,
  '23514', null, 'a shift longer than 24 hours is refused');
select throws_ok($$ select public.save_shift('cccccccc-0000-4000-8000-000000000003', now() + interval '1 hour', now() + interval '2 hours') $$,
  '22023', null, 'no shifts in the future');
select lives_ok($$ select public.delete_shift((select id from public.work_shifts where note = 'paberil')) $$, 'owner deletes a shift');
select is((select count(*) from public.work_shifts)::int, 2, 'deleted shift is gone');

-- ---------------------------------------------------------------------------
-- Company B sees nothing of company A
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select count(*) from public.work_shifts)::int, 0, 'other company sees no shifts');
select throws_ok($$ select public.save_shift('cccccccc-0000-4000-8000-000000000003', now() - interval '5 hours', now() - interval '1 hour') $$,
  '23514', null, 'other company owner cannot add shifts to my mechanic');
select is((select count(*) from public.appointments where title = 'Unassigned')::int, 0, 'other company sees no bookings of A');

select * from finish();
rollback;
