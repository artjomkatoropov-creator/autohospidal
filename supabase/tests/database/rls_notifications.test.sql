-- RLS and rules tests for notifications.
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
insert into public.customers (company_id, name, email, phone)
select id, 'Jaan Tamm', 'jaan@example.com', '+372 5123 4567' from public.companies where name = 'Garage A';
insert into public.customers (company_id, name, email)
select id, 'Other', 'other@example.com' from public.companies where name = 'Garage A';
insert into public.work_orders (company_id, customer_id, assigned_to)
select company_id, id, 'cccccccc-0000-4000-8000-000000000003' from public.customers where name = 'Jaan Tamm';

create temp table _ids as
  -- only this test's rows: the dev database may hold real orders too
  select 'customer' as kind, c.name, c.id from public.customers c
    join public.companies co on co.id = c.company_id where co.name like 'Garage %'
  union all select 'order', 'order', o.id from public.work_orders o
    join public.companies co on co.id = o.company_id where co.name like 'Garage %'
  union all select 'company', name, id from public.companies where name like 'Garage %';
grant select on _ids to public;

-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.notifications (company_id, customer_id, work_order_id, channel, recipient, subject, body, status)
     values (public.current_company_id(), (select id from _ids where name = 'Jaan Tamm'), (select id from _ids where kind = 'order'),
             'email', 'Jaan@Example.com', 'Valmis', 'Teie auto on valmis', 'manual') $$,
  'owner can log a manual email to the customer'
);
select isnt((select sent_at from public.notifications), null, 'manual notification gets a send time');

select throws_ok(
  $$ insert into public.notifications (company_id, customer_id, work_order_id, channel, recipient, body, status)
     values (public.current_company_id(), (select id from _ids where name = 'Jaan Tamm'), (select id from _ids where kind = 'order'),
             'email', 'someone@else.com', 'Spam', 'queued') $$,
  '23514', null,
  'cannot send to an address that is not the customer''s'
);

select throws_ok(
  $$ insert into public.notifications (company_id, customer_id, work_order_id, channel, recipient, body, status)
     values (public.current_company_id(), (select id from _ids where name = 'Other'), (select id from _ids where kind = 'order'),
             'email', 'other@example.com', 'Wrong order', 'queued') $$,
  '23514', null,
  'cannot attach another customer''s order'
);

select throws_ok(
  $$ insert into public.notifications (company_id, customer_id, work_order_id, channel, recipient, body, status)
     values (public.current_company_id(), (select id from _ids where name = 'Jaan Tamm'), (select id from _ids where kind = 'order'),
             'sms', '+372 5123 4567', 'Fake sent', 'sent') $$,
  '42501', null,
  'app cannot mark a notification as sent by the service'
);

select throws_ok(
  $$ update public.notifications set status = 'sent' $$,
  '42501', null,
  'app cannot change notification status'
);

-- Assigned mechanic
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select count(*) from public.notifications)::int, 1, 'assigned mechanic sees notifications of own order');
select lives_ok(
  $$ insert into public.notifications (company_id, customer_id, work_order_id, channel, recipient, body, status)
     values (public.current_company_id(), (select id from _ids where name = 'Jaan Tamm'), (select id from _ids where kind = 'order'),
             'sms', '+372 5123 4567', 'Auto valmis', 'manual') $$,
  'assigned mechanic can notify the customer'
);

-- Other mechanic
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is_empty($$ select * from public.notifications $$, 'other mechanic sees nothing');
select throws_ok(
  $$ insert into public.notifications (company_id, customer_id, work_order_id, channel, recipient, body, status)
     values (public.current_company_id(), (select id from _ids where name = 'Jaan Tamm'), (select id from _ids where kind = 'order'),
             'sms', '+372 5123 4567', 'x', 'manual') $$,
  '42501', null,
  'other mechanic cannot notify about someone else''s order'
);

-- Owner B
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is_empty($$ select * from public.notifications $$, 'owner B sees nothing of Garage A');
select throws_ok(
  $$ insert into public.notifications (company_id, customer_id, channel, recipient, body, status)
     select id, (select id from _ids where name = 'Jaan Tamm'), 'email', 'jaan@example.com', 'x', 'queued'
     from _ids where name = 'Garage A' $$,
  '42501', null,
  'owner B cannot write into Garage A'
);

-- GDPR
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
delete from public.customers where name = 'Jaan Tamm';
select is_empty($$ select * from public.notifications $$, 'notifications are deleted with the customer');

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select * from public.notifications $$, '42501', null, 'anon cannot read notifications');

reset role;
select * from finish();
rollback;
