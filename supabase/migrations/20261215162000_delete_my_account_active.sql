-- delete_my_account: also not while a car is still in the workshop
-- (the workshop must be able to reach the owner).
create or replace function public.delete_my_account()
returns void language plpgsql volatile security definer set search_path = '' as $$
declare c public.customers := public.my_customer_or_fail();
begin
  if exists (select 1 from public.work_orders where customer_id = c.id and status = 'delivered' and paid_at is null) then
    raise exception 'unpaid';
  end if;
  if exists (select 1 from public.work_orders where customer_id = c.id and status <> 'delivered') then
    raise exception 'active_order';
  end if;
  delete from public.customers where id = c.id;
  delete from auth.users where id = auth.uid();
end;
$$;
