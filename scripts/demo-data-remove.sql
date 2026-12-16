-- Removes the demo data loaded by scripts/demo-data.sql and everything the
-- app later created for demo customers or demo staff (e.g. an order made by
-- clicking "customer arrived" on a demo booking). Real data is not touched.
-- Run: supabase db query --remote --yes -f scripts/demo-data-remove.sql

begin;

create temp table demo_customers on commit drop as select id from public.customers where id::text like 'deadbeef-%';
create temp table demo_staff on commit drop as select id from public.profiles where id::text like 'deadbeef-%';
create temp table demo_orders on commit drop as
  select id from public.work_orders
  where id::text like 'deadbeef-%' or customer_id in (select id from demo_customers);

delete from public.notifications where customer_id in (select id from demo_customers) or work_order_id in (select id from demo_orders);
delete from public.reviews where id::text like 'deadbeef-%' or work_order_id in (select id from demo_orders);
delete from public.rentals where id::text like 'deadbeef-%' or car_id::text like 'deadbeef-%'
  or customer_id in (select id from demo_customers) or work_order_id in (select id from demo_orders);
delete from public.roadside_jobs where id::text like 'deadbeef-%' or customer_id in (select id from demo_customers)
  or work_order_id in (select id from demo_orders);
delete from public.appointments where id::text like 'deadbeef-%' or customer_id in (select id from demo_customers)
  or work_order_id in (select id from demo_orders);
delete from public.work_order_items where work_order_id in (select id from demo_orders);
delete from public.work_orders where id in (select id from demo_orders);
delete from public.tire_sets where id::text like 'deadbeef-%' or customer_id in (select id from demo_customers);
delete from public.vehicles where id::text like 'deadbeef-%' or customer_id in (select id from demo_customers);
delete from public.customers where id in (select id from demo_customers);
delete from public.fleet_cars where id::text like 'deadbeef-%';
delete from public.work_shifts where id::text like 'deadbeef-%';
delete from public.staff_pay_rates where id::text like 'deadbeef-%';

-- real rows that point at demo staff lose that link instead of being deleted
update public.work_orders set assigned_to = null where assigned_to in (select id from demo_staff);
update public.appointments set assigned_to = null where assigned_to in (select id from demo_staff);
update public.roadside_jobs set assigned_to = null where assigned_to in (select id from demo_staff);
delete from auth.users where id in (select id from demo_staff);

select
  (select count(*) from public.customers where id::text like 'deadbeef-%') as customers_left,
  (select count(*) from public.profiles where id::text like 'deadbeef-%') as staff_left;

commit;
