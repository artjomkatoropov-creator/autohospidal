-- Public home page data (public_site_info): only what the website shows.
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
insert into public.booking_settings (company_id, enabled, slug)
select id, true, 'garage-a' from public.companies where name = 'Garage A';
insert into public.service_catalog (company_id, name, category, unit, price_cents, vat_rate, bookable)
select id, 'Keevitustööd', 'repair', 'hour', 5200, 24, true from public.companies where name = 'Garage A';
insert into public.service_catalog (company_id, name, category, unit, price_cents, vat_rate, is_active)
select id, 'Old', 'repair', 'hour', 100, 24, false from public.companies where name = 'Garage A';
insert into public.service_catalog (company_id, name, category, unit, price_cents, vat_rate)
select id, 'Abimaterjalid', 'materials', 'piece', 100, 24 from public.companies where name = 'Garage A';
insert into public.service_catalog (company_id, name, category, unit, price_cents, vat_rate)
select id, 'B service', 'repair', 'hour', 9900, 24 from public.companies where name = 'Garage B';
insert into public.fleet_cars (company_id, plate, make, model)
select id, '777AUD', 'Audi', 'A4' from public.companies where name = 'Garage A';
insert into public.customers (company_id, name, phone)
select id, 'Private Person', '+372 5000 0000' from public.companies where name = 'Garage A';

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select is(public.public_site_info('Garage-A')->'company'->>'name', 'Garage A', 'visitor sees the company');
select is(jsonb_array_length(public.public_site_info('garage-a')->'services'), 1, 'only active services, no materials, no other company');
select is(public.public_site_info('garage-a')->'services'->0->>'price_cents', '5200', 'visitor sees the price');
select is((public.public_site_info('garage-a')->'services'->0->>'bookable')::boolean, true, 'bookable service links to booking');
select is(public.public_site_info('garage-a')->'rental'->>'daily_price_cents', '2500', 'rental price from the company cars');
select is(public.public_site_info('garage-a')->'rental'->>'cars', '1', 'number of rental cars');
select ok(public.public_site_info('garage-a')::text not like '%Private Person%', 'no customer data on the page');
select is(public.public_site_info('nope'), null, 'unknown link shows nothing');

select * from finish();
rollback;
