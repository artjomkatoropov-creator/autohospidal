-- Staff results also show hours on the work timer, next to the hours billed
-- in orders ("4 work hours" next to a full month on the timer was confusing).

create or replace function public.staff_results(p_user uuid, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_company uuid := public.current_company_id();
  v_from timestamptz := (p_from::timestamp at time zone 'Europe/Tallinn');
  v_to   timestamptz := ((p_to + 1)::timestamp at time zone 'Europe/Tallinn');
  v_result jsonb;
begin
  if v_company is null
     or not exists (select 1 from public.profiles where id = p_user and company_id = v_company)
     or (p_user <> auth.uid() and public.current_user_role() <> 'owner') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'invalid period' using errcode = '22023';
  end if;

  with orders as (
    select id from public.work_orders
    where company_id = v_company and assigned_to = p_user
      and status = 'delivered' and delivered_at >= v_from and delivered_at < v_to
  )
  select jsonb_build_object(
    'orders_delivered', (select count(*) from orders),
    'work_hours', coalesce((
      select sum(i.quantity) from public.work_order_items i
      where i.work_order_id in (select id from orders) and i.type = 'service' and i.unit = 'hour'
    ), 0),
    'services_done', (
      select count(*) from public.work_order_items i
      where i.work_order_id in (select id from orders) and i.type = 'service'
    ),
    'roadside_done', (
      select count(*) from public.roadside_jobs r
      where r.company_id = v_company and r.assigned_to = p_user and r.status = 'done'
        and r.done_at >= v_from and r.done_at < v_to
    ),
    'appointments_arrived', (
      select count(*) from public.appointments a
      where a.company_id = v_company and a.assigned_to = p_user and a.status = 'arrived'
        and a.starts_at >= v_from and a.starts_at < v_to
    ),
    -- time on the work timer; a shift counts on the day it started (as in pay)
    'shift_minutes', coalesce((
      select floor(sum(extract(epoch from (coalesce(s.ended_at, now()) - s.started_at))) / 60)::integer
      from public.work_shifts s
      where s.company_id = v_company and s.user_id = p_user
        and s.started_at >= v_from and s.started_at < v_to
    ), 0),
    'orders_in_progress', (
      select count(*) from public.work_orders w
      where w.company_id = v_company and w.assigned_to = p_user and w.status <> 'delivered'
    )
  ) into v_result;
  return v_result;
end;
$$;
