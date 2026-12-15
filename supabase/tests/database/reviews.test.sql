-- Reviews: a customer rates own delivered orders once; owner sees all,
-- a mechanic sees only reviews of own work, admin nothing; the public site
-- shows only owner-approved reviews with a first name.
-- Runs inside a transaction and rolls back: leaves no data behind.

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select no_plan();

insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'owner-a@test.invalid', 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'owner-b@test.invalid', 'authenticated', 'authenticated'),
  ('cccccccc-0000-4000-8000-000000000003', 'jaan@test.invalid',    'authenticated', 'authenticated'),
  ('dddddddd-0000-4000-8000-000000000004', 'mari@test.invalid',    'authenticated', 'authenticated'),
  ('eeeeeeee-0000-4000-8000-000000000005', 'mech1@test.invalid',   'authenticated', 'authenticated'),
  ('ffffffff-0000-4000-8000-000000000006', 'mech2@test.invalid',   'authenticated', 'authenticated'),
  ('99999999-0000-4000-8000-000000000009', 'admin@test.invalid',   'authenticated', 'authenticated');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","email":"owner-a@test.invalid"}', true);
select public.create_company('Garage A', 'Owner A');
insert into public.booking_settings (company_id, enabled, slug) values (public.current_company_id(), true, 'garage-a-reviews');
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated","email":"owner-b@test.invalid"}', true);
select public.create_company('Garage B', 'Owner B');

select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated","email":"jaan@test.invalid"}', true);
select public.register_customer('garage-a-reviews', 'Jaan Tamm', '+372 5123 4567', 'et', false);
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-4000-8000-000000000004","role":"authenticated","email":"mari@test.invalid"}', true);
select public.register_customer('garage-a-reviews', 'Mari Mets', null, 'et', false);

reset role;
insert into public.profiles (id, company_id, full_name, role)
select 'eeeeeeee-0000-4000-8000-000000000005', id, 'Mart Meister', 'mechanic' from public.companies where name = 'Garage A';
insert into public.profiles (id, company_id, full_name, role)
select 'ffffffff-0000-4000-8000-000000000006', id, 'Peeter Teine', 'mechanic' from public.companies where name = 'Garage A';
insert into public.profiles (id, company_id, full_name, role)
select '99999999-0000-4000-8000-000000000009', id, 'Admin A', 'admin' from public.companies where name = 'Garage A';
-- Jaan: delivered order by Mart, delivered order by Peeter, open order by Mart. Mari: delivered, no mechanic.
insert into public.work_orders (company_id, customer_id, assigned_to, complaint)
select c.company_id, c.id, 'eeeeeeee-0000-4000-8000-000000000005', 'J1 done' from public.customers c where c.name = 'Jaan Tamm';
insert into public.work_orders (company_id, customer_id, assigned_to, complaint)
select c.company_id, c.id, 'ffffffff-0000-4000-8000-000000000006', 'J2 done' from public.customers c where c.name = 'Jaan Tamm';
insert into public.work_orders (company_id, customer_id, assigned_to, complaint)
select c.company_id, c.id, 'eeeeeeee-0000-4000-8000-000000000005', 'J3 open' from public.customers c where c.name = 'Jaan Tamm';
insert into public.work_orders (company_id, customer_id, complaint)
select c.company_id, c.id, 'M1 done' from public.customers c where c.name = 'Mari Mets';
update public.work_orders set status = 'delivered' where complaint like '% done';
create temp table _o as select id, complaint from public.work_orders where complaint in ('J1 done', 'J2 done', 'J3 open', 'M1 done');
grant select on _o to public;

-- ---------------------------------------------------------------------------
-- Customer
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated","email":"jaan@test.invalid"}', true);
select is(jsonb_array_length(public.my_unreviewed_orders()), 2, 'two delivered orders wait for a review');
select is(public.my_order_review((select id from _o where complaint = 'J1 done')) ->> 'mechanic_name', 'Mart', 'mechanic first name only');
select is((public.my_order_review((select id from _o where complaint = 'J1 done')) ->> 'can_review')::boolean, true, 'can review a delivered order');
select throws_ok($$ select public.submit_review((select id from _o where complaint = 'J3 open'), 5, 5, '') $$, '22023', null, 'open order cannot be reviewed');
select throws_ok($$ select public.submit_review((select id from _o where complaint = 'M1 done'), 5, 5, '') $$, 'P0002', null, 'cannot review someone else''s order');
select throws_ok($$ select public.submit_review((select id from _o where complaint = 'J1 done'), 6, 5, '') $$, '23514', null, 'rating must be 1–5');
select lives_ok($$ select public.submit_review((select id from _o where complaint = 'J1 done'), 5, 4, '  Kiire ja korralik töö  ') $$, 'Jaan reviews J1');
select throws_ok($$ select public.submit_review((select id from _o where complaint = 'J1 done'), 1, 1, 'again') $$, '23505', null, 'only one review per order');
select lives_ok($$ select public.submit_review((select id from _o where complaint = 'J2 done'), 3, 2, 'Kallis') $$, 'Jaan reviews J2');
select is(public.my_order_review((select id from _o where complaint = 'J1 done')) -> 'review' ->> 'comment', 'Kiire ja korralik töö', 'comment saved trimmed');
select is(jsonb_array_length(public.my_unreviewed_orders()), 0, 'nothing left to review');
select is((select count(*) from public.reviews)::int, 0, 'customer cannot read the reviews table');
select throws_ok($$ select public.set_review_public((select id from public.reviews limit 1), true) $$, '42501', null, 'customer cannot publish');

select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-4000-8000-000000000004","role":"authenticated","email":"mari@test.invalid"}', true);
select lives_ok($$ select public.submit_review((select id from _o where complaint = 'M1 done'), 4, 5, null) $$, 'Mari reviews an order without mechanic');

reset role;
select is((select mechanic_rating from public.reviews r join _o on _o.id = r.work_order_id where _o.complaint = 'M1 done'), null::smallint,
  'no mechanic rating without a mechanic');
select throws_ok($$ insert into public.reviews (company_id, work_order_id, customer_id, workshop_rating) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 5) $$,
  '23503', null, 'review must belong to a real order and customer');
set local role authenticated;

-- ---------------------------------------------------------------------------
-- Staff
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"eeeeeeee-0000-4000-8000-000000000005","role":"authenticated"}', true);
select is((select count(*) from public.reviews)::int, 1, 'mechanic sees only reviews of own work');
select is((public.review_ratings() -> 'mechanics' -> 0 ->> 'avg')::numeric, 4.00, 'mechanic sees own rating');
select is(jsonb_array_length(public.review_ratings() -> 'mechanics'), 1, 'mechanic does not see colleagues');
select is(public.review_ratings() -> 'workshop', 'null'::jsonb, 'mechanic gets no workshop summary');
select throws_ok($$ insert into public.reviews (company_id, work_order_id, customer_id, workshop_rating) select company_id, work_order_id, customer_id, 5 from public.reviews $$,
  '42501', null, 'staff cannot write reviews');

select set_config('request.jwt.claims', '{"sub":"99999999-0000-4000-8000-000000000009","role":"authenticated"}', true);
select is((select count(*) from public.reviews)::int, 0, 'admin sees no reviews');
select throws_ok($$ select public.review_ratings() $$, '42501', null, 'admin gets no ratings');

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select count(*) from public.reviews)::int, 3, 'owner sees all reviews');
select is((public.review_ratings() -> 'workshop' ->> 'avg')::numeric, 4.00, 'workshop average (5+3+4)/3');
select is(jsonb_array_length(public.review_ratings() -> 'mechanics'), 2, 'owner sees every rated mechanic');

-- ---------------------------------------------------------------------------
-- Public site
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select is((public.public_site_info('garage-a-reviews') -> 'reviews' ->> 'avg')::numeric, 4.0, 'public average from 3 reviews');
select is(jsonb_array_length(public.public_site_info('garage-a-reviews') -> 'reviews' -> 'items'), 0, 'nothing public before approval');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
select lives_ok($$ select public.set_review_public((select r.id from public.reviews r join _o on _o.id = r.work_order_id where _o.complaint = 'J1 done'), true) $$,
  'owner approves a review');
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select is(public.public_site_info('garage-a-reviews') -> 'reviews' -> 'items' -> 0 ->> 'name', 'Jaan', 'public review shows first name only');
select is(jsonb_array_length(public.public_site_info('garage-a-reviews') -> 'reviews' -> 'items'), 1, 'only the approved review is public');
select ok((public.public_site_info('garage-a-reviews') -> 'reviews')::text not like '%Tamm%', 'no surname on the site');
select ok((public.public_site_info('garage-a-reviews') -> 'reviews')::text not like '%Mart%', 'no mechanic name on the site');
select throws_ok($$ select count(*) from public.reviews $$, '42501', null, 'anon cannot read the table');

-- ---------------------------------------------------------------------------
-- Other company, GDPR deletion
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select count(*) from public.reviews)::int, 0, 'other company sees no reviews');
select throws_ok($$ select public.set_review_public((select id from _o limit 1), true) $$, 'P0002', null, 'other owner cannot publish');

-- deletion needs paid orders and no car in the workshop
reset role;
update public.work_orders set status = 'delivered' where id in (select id from _o where complaint like 'J%');
update public.work_orders set paid_at = now(), payment_method = 'cash' where id in (select id from _o where complaint like 'J%');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated","email":"jaan@test.invalid"}', true);
select lives_ok($$ select public.delete_my_account() $$, 'Jaan deletes his account');
reset role;
select is((select count(*) from public.reviews r join _o on _o.id = r.work_order_id where _o.complaint like 'J%')::int, 0, 'his reviews are gone too');

select * from finish();
rollback;
