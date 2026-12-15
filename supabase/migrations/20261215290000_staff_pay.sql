-- Step 22: hourly rate and "my income".
--
-- * staff_pay_rates: the owner sets a staff member's hourly rate from a date
--   on. A new rate does not change money already earned: every shift is paid
--   with the rate valid on the day it started (Tallinn time).
-- * A staff member sees only the own rate; the owner sees everyone's.
--   Not kept on profiles on purpose: colleagues can read each other's profile.
-- * staff_earnings(user, from, to): hours from work_shifts × rate, by day,
--   and the work orders the person did with their work lines — WITHOUT the
--   customer's prices (mechanics never see revenue).
-- * company_payroll(from, to): owner only, hours and pay of every staff member.

create table public.staff_pay_rates (
  id                 uuid primary key default gen_random_uuid(),
  company_id         uuid not null references public.companies (id) on delete cascade,
  user_id            uuid not null references public.profiles (id) on delete cascade,
  valid_from         date not null,
  hourly_rate_cents  integer not null check (hourly_rate_cents between 0 and 100000),
  created_by         uuid references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (user_id, valid_from)
);

create index staff_pay_rates_company_idx on public.staff_pay_rates (company_id);

create trigger staff_pay_rates_set_updated_at
  before update on public.staff_pay_rates
  for each row execute function public.set_updated_at();

alter table public.staff_pay_rates enable row level security;

create policy "staff_pay_rates_select_own_or_owner" on public.staff_pay_rates
  for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (user_id = (select auth.uid()) or (select public.current_user_role()) = 'owner')
  );

revoke all on table public.staff_pay_rates from anon, authenticated;
grant select on table public.staff_pay_rates to authenticated;

-- Owner: set the rate of a staff member from a date on (same date = replace).
create or replace function public.set_hourly_rate(p_user uuid, p_rate_cents integer, p_valid_from date default null)
returns public.staff_pay_rates language plpgsql security definer set search_path = '' as $$
declare
  v_company uuid := public.current_company_id();
  v_from date := coalesce(p_valid_from, (now() at time zone 'Europe/Tallinn')::date);
  v_row public.staff_pay_rates;
begin
  if v_company is null or public.current_user_role() <> 'owner' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_user and p.company_id = v_company) then
    raise exception 'user is not in this company' using errcode = '23514';
  end if;
  insert into public.staff_pay_rates (company_id, user_id, valid_from, hourly_rate_cents, created_by)
  values (v_company, p_user, v_from, p_rate_cents, auth.uid())
  on conflict (user_id, valid_from) do update
    set hourly_rate_cents = excluded.hourly_rate_cents, created_by = excluded.created_by
  returning * into v_row;
  return v_row;
end;
$$;

-- Rate of a person on a day (0 when none is set yet). Internal helper.
create or replace function public.rate_on(p_user uuid, p_day date)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce((
    select r.hourly_rate_cents from public.staff_pay_rates r
    where r.user_id = p_user and r.valid_from <= p_day
    order by r.valid_from desc limit 1
  ), 0)
$$;

create or replace function public.staff_earnings(p_user uuid, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_company uuid := public.current_company_id();
  v_from timestamptz := (p_from::timestamp at time zone 'Europe/Tallinn');
  v_to   timestamptz := ((p_to + 1)::timestamp at time zone 'Europe/Tallinn');
  v_result jsonb;
begin
  if v_company is null
     or not exists (select 1 from public.profiles p where p.id = p_user and p.company_id = v_company)
     or (p_user <> auth.uid() and public.current_user_role() <> 'owner') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_to < p_from or p_to - p_from > 370 then
    raise exception 'invalid period' using errcode = '22023';
  end if;

  with shifts as (
    select s.id, s.started_at, coalesce(s.ended_at, now()) as ended_at, s.ended_at is null as running,
           (s.started_at at time zone 'Europe/Tallinn')::date as day,
           extract(epoch from coalesce(s.ended_at, now()) - s.started_at) / 60.0 as minutes
    from public.work_shifts s
    where s.user_id = p_user and s.started_at >= v_from and s.started_at < v_to
  ),
  paid as (
    select sh.*, public.rate_on(p_user, sh.day) as rate,
           round(sh.minutes * public.rate_on(p_user, sh.day) / 60.0)::integer as earned
    from shifts sh
  ),
  days as (
    select day, min(started_at) as first_start, max(ended_at) as last_end, bool_or(running) as running,
           sum(minutes) as minutes, sum(earned) as earned, count(*) as shifts
    from paid group by day
  ),
  orders as (
    select w.id, w.number_year, w.number, w.status, w.vehicle_label, w.delivered_at, w.created_at,
           v.plate
    from public.work_orders w
    left join public.vehicles v on v.id = w.vehicle_id
    where w.company_id = v_company and w.assigned_to = p_user
      and ((w.status = 'delivered' and w.delivered_at >= v_from and w.delivered_at < v_to)
           or (w.status <> 'delivered' and w.created_at < v_to))
  )
  select jsonb_build_object(
    'rate_cents', public.rate_on(p_user, least(p_to, (now() at time zone 'Europe/Tallinn')::date)),
    'minutes', coalesce((select round(sum(minutes)) from paid), 0),
    'earned_cents', coalesce((select sum(earned) from paid), 0),
    'running', exists (select 1 from paid where running),
    'days', coalesce((
      select jsonb_agg(jsonb_build_object(
        'day', d.day, 'first_start', d.first_start, 'last_end', d.last_end, 'running', d.running,
        'minutes', round(d.minutes), 'earned_cents', d.earned, 'shifts', d.shifts
      ) order by d.day desc) from days d
    ), '[]'::jsonb),
    'orders', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id, 'number_year', o.number_year, 'number', o.number, 'status', o.status,
        'vehicle_label', o.vehicle_label, 'plate', o.plate, 'delivered_at', o.delivered_at,
        'created_at', o.created_at,
        'work_hours', coalesce((select sum(i.quantity) from public.work_order_items i
                                where i.work_order_id = o.id and i.type = 'service' and i.unit = 'hour'), 0),
        'works', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'quantity', i.quantity, 'unit', i.unit)
                                            order by i.sort_order, i.created_at)
                           from public.work_order_items i
                           where i.work_order_id = o.id and i.type = 'service'), '[]'::jsonb)
      ) order by coalesce(o.delivered_at, o.created_at) desc) from orders o
    ), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

create or replace function public.company_payroll(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_company uuid := public.current_company_id();
  v_from timestamptz := (p_from::timestamp at time zone 'Europe/Tallinn');
  v_to   timestamptz := ((p_to + 1)::timestamp at time zone 'Europe/Tallinn');
begin
  if v_company is null or public.current_user_role() <> 'owner' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_to < p_from or p_to - p_from > 370 then
    raise exception 'invalid period' using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_agg(row order by row ->> 'full_name')
    from (
      select jsonb_build_object(
        'user_id', p.id, 'full_name', p.full_name, 'role', p.role,
        'rate_cents', public.rate_on(p.id, least(p_to, (now() at time zone 'Europe/Tallinn')::date)),
        'minutes', coalesce(round(sum(extract(epoch from coalesce(s.ended_at, now()) - s.started_at) / 60.0)), 0),
        'earned_cents', coalesce(sum(round(extract(epoch from coalesce(s.ended_at, now()) - s.started_at) / 60.0
                                     * public.rate_on(p.id, (s.started_at at time zone 'Europe/Tallinn')::date) / 60.0)), 0)
      ) as row
      from public.profiles p
      left join public.work_shifts s on s.user_id = p.id and s.started_at >= v_from and s.started_at < v_to
      where p.company_id = v_company and (p.is_active or s.id is not null)
      group by p.id, p.full_name, p.role
    ) x
  ), '[]'::jsonb);
end;
$$;

revoke execute on function public.set_hourly_rate(uuid, integer, date) from public, anon;
revoke execute on function public.rate_on(uuid, date) from public, anon, authenticated;
revoke execute on function public.staff_earnings(uuid, date, date) from public, anon;
revoke execute on function public.company_payroll(date, date) from public, anon;
grant execute on function public.set_hourly_rate(uuid, integer, date) to authenticated;
grant execute on function public.staff_earnings(uuid, date, date) to authenticated;
grant execute on function public.company_payroll(date, date) to authenticated;
