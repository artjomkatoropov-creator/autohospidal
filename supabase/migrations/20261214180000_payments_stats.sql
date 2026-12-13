-- Step 9: payments, debts and statistics.
--
-- Debt = delivered order with a total that is not paid yet. Debts are shown
-- only inside the app to owner/admin (never public, GDPR).

alter table public.work_orders
  add column paid_at        timestamptz,
  add column payment_method text check (payment_method in ('cash', 'card', 'transfer')),
  add column due_date       date,
  add column reminded_at    timestamptz,
  add column payment_note   text check (char_length(payment_note) <= 500),
  add constraint work_orders_paid_has_method check (paid_at is null or payment_method is not null);

create index work_orders_unpaid_idx on public.work_orders (company_id, due_date)
  where paid_at is null and status = 'delivered';
create index work_orders_delivered_idx on public.work_orders (company_id, delivered_at)
  where status = 'delivered';

grant update (paid_at, payment_method, due_date, reminded_at, payment_note)
  on table public.work_orders to authenticated;

-- Payment fields: managers only. Due date defaults to the delivery day
-- (pay at pick-up), or +14 days for company customers (invoice).
create or replace function public.work_orders_payment_rules()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (select public.current_user_role()) = 'mechanic' and (
       new.paid_at is distinct from old.paid_at
    or new.payment_method is distinct from old.payment_method
    or new.due_date is distinct from old.due_date
    or new.reminded_at is distinct from old.reminded_at
    or new.payment_note is distinct from old.payment_note
  ) then
    raise exception 'mechanic cannot change payment' using errcode = '42501';
  end if;

  if new.paid_at is null then
    new.payment_method := null;
  elsif new.paid_at > now() + interval '1 minute' then
    raise exception 'payment date in the future' using errcode = '23514';
  end if;

  if new.status = 'delivered' and new.due_date is null then
    new.due_date := (coalesce(new.delivered_at, now()) at time zone 'Europe/Tallinn')::date
      + case when exists (select 1 from public.customers c where c.id = new.customer_id and c.kind = 'company')
             then 14 else 0 end;
  end if;
  return new;
end;
$$;

-- Before-triggers run in name order: this one after work_orders_before_write,
-- so delivered_at is already set.
create trigger work_orders_z_payment_rules
  before insert or update on public.work_orders
  for each row execute function public.work_orders_payment_rules();

-- Existing delivered orders get their due date.
update public.work_orders set due_date = (delivered_at at time zone 'Europe/Tallinn')::date
where status = 'delivered' and due_date is null and delivered_at is not null;


-- ---------------------------------------------------------------------------
-- Statistics for the owner. Revenue counts delivered orders by delivery day
-- (Europe/Tallinn); "paid" counts money received by payment day.
-- ---------------------------------------------------------------------------
create or replace function public.company_stats(p_from date, p_to date)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  v_company uuid := public.current_company_id();
  v_from timestamptz;
  v_to   timestamptz;
  v_result jsonb;
begin
  if (select public.current_user_role()) is distinct from 'owner' then
    raise exception 'only the owner sees statistics' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'invalid period' using errcode = '22023';
  end if;
  v_from := p_from::timestamp at time zone 'Europe/Tallinn';
  v_to   := (p_to + 1)::timestamp at time zone 'Europe/Tallinn';

  with done as (
    select o.*
    from public.work_orders o
    where o.company_id = v_company and o.status = 'delivered'
      and o.delivered_at >= v_from and o.delivered_at < v_to
  )
  select jsonb_build_object(
    'revenue_gross', coalesce((select sum(total_gross_cents) from done), 0),
    'revenue_net',   coalesce((select sum(total_net_cents) from done), 0),
    'revenue_vat',   coalesce((select sum(total_vat_cents) from done), 0),
    'orders',        (select count(*) from done),
    'avg_check',     coalesce((select round(avg(total_gross_cents)) from done), 0),
    'paid_gross',    coalesce((select sum(total_gross_cents) from public.work_orders
                               where company_id = v_company and paid_at >= v_from and paid_at < v_to), 0),
    'services_gross', coalesce((select sum(round(i.quantity * i.unit_price_cents)) from public.work_order_items i
                               join done on done.id = i.work_order_id where i.type = 'service'), 0),
    'parts_gross',   coalesce((select sum(round(i.quantity * i.unit_price_cents)) from public.work_order_items i
                               join done on done.id = i.work_order_id where i.type = 'part'), 0),
    'by_day', coalesce((
      select jsonb_agg(jsonb_build_object('day', d, 'gross', g, 'orders', n) order by d)
      from (select (delivered_at at time zone 'Europe/Tallinn')::date d, sum(total_gross_cents) g, count(*) n
            from done group by 1) x), '[]'::jsonb),
    'by_mechanic', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.assigned_to, 'name', p.full_name, 'gross', x.g, 'orders', x.n) order by x.g desc)
      from (select assigned_to, sum(total_gross_cents) g, count(*) n from done group by 1) x
      left join public.profiles p on p.id = x.assigned_to), '[]'::jsonb),
    'top_services', coalesce((
      select jsonb_agg(jsonb_build_object('name', name, 'gross', g, 'count', n) order by g desc)
      from (select i.name, sum(round(i.quantity * i.unit_price_cents)) g, count(*) n
            from public.work_order_items i join done on done.id = i.work_order_id
            where i.type = 'service' group by i.name order by 2 desc limit 10) x), '[]'::jsonb),
    'open_orders', (select count(*) from public.work_orders where company_id = v_company and status <> 'delivered'),
    'debt_gross', coalesce((select sum(total_gross_cents) from public.work_orders
                            where company_id = v_company and status = 'delivered' and paid_at is null
                              and total_gross_cents > 0), 0),
    'debt_count', (select count(*) from public.work_orders
                   where company_id = v_company and status = 'delivered' and paid_at is null
                     and total_gross_cents > 0)
  ) into v_result;
  return v_result;
end;
$$;

revoke execute on function public.company_stats(date, date) from public, anon;
grant execute on function public.company_stats(date, date) to authenticated;
