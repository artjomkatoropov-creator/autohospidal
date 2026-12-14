-- Staff invitations, roles and deactivation.
-- Runs inside a transaction and rolls back: leaves no data behind.

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select no_plan();

insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'owner-a@test.invalid', 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'owner-b@test.invalid', 'authenticated', 'authenticated'),
  ('cccccccc-0000-4000-8000-000000000003', 'mech@test.invalid',    'authenticated', 'authenticated'),
  ('dddddddd-0000-4000-8000-000000000004', 'other@test.invalid',   'authenticated', 'authenticated');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","email":"owner-a@test.invalid"}', true);
select public.create_company('Garage A', 'Owner A');
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated","email":"owner-b@test.invalid"}', true);
select public.create_company('Garage B', 'Owner B');

create temp table _t (name text, token text);
grant select, insert on _t to public;

-- Owner A invites
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","email":"owner-a@test.invalid"}', true);
insert into _t select 'first', public.invite_staff('Mech@Test.invalid', 'Mart Meister', 'mechanic');
insert into _t select 'second', public.invite_staff('mech@test.invalid', 'Mart Meister', 'mechanic');
select is((select count(*) from public.staff_invitations where revoked_at is null)::int, 1, 'new invitation replaces the open one');
select is(length((select token from _t where name = 'second')), 48, 'secret is 48 hex characters');
select throws_ok($$ select token_hash from public.staff_invitations $$, '42501', null, 'owner cannot read the secret hash');
reset role;
select is((select count(*) from public.staff_invitations where token_hash = (select token from _t where name = 'second'))::int, 0, 'secret itself is not stored');
set local role authenticated;
select throws_ok($$ select public.invite_staff('x@test.invalid', 'X', 'owner') $$, '22023', null, 'cannot invite as owner');

-- Anyone with the link sees who it is for
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is(public.staff_invitation_info((select token from _t where name = 'second'))->>'status', 'valid', 'link is valid');
select is(public.staff_invitation_info((select token from _t where name = 'first'))->>'status', 'revoked', 'replaced link is revoked');
select is(public.staff_invitation_info('wrong'), null, 'wrong secret shows nothing');
select throws_ok($$ select * from public.staff_invitations $$, '42501', null, 'anon cannot read invitations');

-- Wrong person cannot accept
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-4000-8000-000000000004","role":"authenticated","email":"other@test.invalid"}', true);
select throws_ok($$ select public.accept_staff_invitation((select token from _t where name = 'second')) $$, '42501', null, 'other email cannot accept');
select throws_ok($$ select public.invite_staff('y@test.invalid', 'Y', 'mechanic') $$, '42501', null, 'user without company cannot invite');

-- Invited mechanic accepts
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated","email":"mech@test.invalid"}', true);
select throws_ok($$ select public.accept_staff_invitation((select token from _t where name = 'first')) $$, 'P0002', null, 'revoked link cannot be used');
select lives_ok($$ select public.accept_staff_invitation((select token from _t where name = 'second')) $$, 'mechanic accepts');
select is(public.current_user_role(), 'mechanic', 'joined as mechanic');
select is((select name from public.companies), 'Garage A', 'mechanic sees own company');
select throws_ok($$ select public.accept_staff_invitation((select token from _t where name = 'second')) $$, 'P0002', null, 'link works only once');
select is((select count(*) from public.company_staff())::int, 0, 'mechanic does not get the staff list with emails');
select throws_ok($$ select public.update_staff_member('aaaaaaaa-0000-4000-8000-000000000001', 'mechanic', true) $$, '42501', null, 'mechanic cannot change roles');
select is_empty($$ select id from public.staff_invitations $$, 'mechanic cannot see invitations');
select throws_ok($$ select public.create_company('Mine', 'Me') $$, 'P0001', null, 'staff member cannot create another company');

-- Owner manages
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","email":"owner-a@test.invalid"}', true);
select is((select count(*) from public.company_staff())::int, 2, 'owner sees both staff members');
select is((select email from public.company_staff() where role = 'mechanic'), 'mech@test.invalid', 'with login email');
select throws_ok($$ select public.invite_staff('mech@test.invalid', 'Again', 'admin') $$, '23505', null, 'cannot invite an existing staff member');
select throws_ok($$ select public.update_staff_member('aaaaaaaa-0000-4000-8000-000000000001', 'admin', true) $$, '42501', null, 'owner cannot demote themselves');
select lives_ok($$ select public.update_staff_member('cccccccc-0000-4000-8000-000000000003', 'admin', true) $$, 'owner makes mechanic an admin');
select lives_ok($$ select public.update_staff_member('cccccccc-0000-4000-8000-000000000003', 'admin', false) $$, 'owner turns access off');
select isnt((select deactivated_at from public.profiles where id = 'cccccccc-0000-4000-8000-000000000003'), null, 'deactivation time saved');

-- Deactivated user sees nothing but their own profile row
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-4000-8000-000000000003","role":"authenticated","email":"mech@test.invalid"}', true);
select is(public.current_company_id(), null, 'deactivated: no company');
select is_empty($$ select * from public.companies $$, 'deactivated: company hidden');
select is((select is_active from public.profiles), false, 'deactivated: sees own row marked inactive');

-- Owner B sees nothing of A
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated","email":"owner-b@test.invalid"}', true);
select is_empty($$ select id from public.staff_invitations $$, 'owner B cannot see Garage A invitations');
select is((select count(*) from public.company_staff())::int, 1, 'owner B sees only own staff');
select throws_ok($$ select public.update_staff_member('cccccccc-0000-4000-8000-000000000003', 'mechanic', true) $$, 'P0002', null, 'owner B cannot touch Garage A staff');

-- Closed company signup
reset role;
insert into public.platform_settings (key, value) values ('company_signup_open', 'false')
  on conflict (key) do update set value = excluded.value;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-4000-8000-000000000004","role":"authenticated","email":"other@test.invalid"}', true);
select is(public.company_signup_open(), false, 'signup reported closed');
select throws_ok($$ select public.create_company('New', 'New Owner') $$, '42501', null, 'closed: nobody can create a company');
select throws_ok($$ select * from public.platform_settings $$, '42501', null, 'settings table is closed');

reset role;
select * from finish();
rollback;
