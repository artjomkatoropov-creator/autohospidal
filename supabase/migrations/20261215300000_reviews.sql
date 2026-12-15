-- Step 23: customer reviews of the workshop and of the mechanic.
--
-- * A customer with a cabinet rates a DELIVERED order of their own, once:
--   workshop 1–5 stars, mechanic 1–5 stars (if the order had one), comment.
-- * Who sees what:
--     owner    — every review of the company, and the mechanics' ratings;
--     mechanic — only reviews of their own work (their rating);
--     admin    — nothing;
--     public   — the workshop's average and the reviews the owner approved,
--                with the customer's first name only (GDPR).
-- * Reviews disappear together with the customer (GDPR deletion).

create table public.reviews (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references public.companies (id) on delete cascade,
  work_order_id    uuid not null unique references public.work_orders (id) on delete cascade,
  customer_id      uuid not null,
  mechanic_id      uuid references public.profiles (id) on delete set null,
  workshop_rating  smallint not null check (workshop_rating between 1 and 5),
  mechanic_rating  smallint check (mechanic_rating between 1 and 5),
  comment          text check (char_length(comment) <= 1000),
  is_public        boolean not null default false,
  approved_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  foreign key (customer_id, company_id) references public.customers (id, company_id) on delete cascade,
  check (mechanic_id is not null or mechanic_rating is null)
);

create index reviews_company_created_idx on public.reviews (company_id, created_at desc);
create index reviews_mechanic_idx on public.reviews (mechanic_id);
create index reviews_customer_idx on public.reviews (customer_id);

create trigger reviews_set_updated_at
  before update on public.reviews
  for each row execute function public.set_updated_at();

alter table public.reviews enable row level security;

create policy "reviews_select_owner_or_own_mechanic" on public.reviews
  for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and ((select public.current_user_role()) = 'owner' or mechanic_id = (select auth.uid()))
  );

revoke all on table public.reviews from anon, authenticated;
grant select on table public.reviews to authenticated;

-- ---------------------------------------------------------------------------
-- Customer cabinet
-- ---------------------------------------------------------------------------

-- Review state of one of my orders: can I rate it, whom, and what I wrote.
create or replace function public.my_order_review(p_order uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'can_review', w.status = 'delivered' and r.id is null,
    'mechanic_name', split_part(btrim(p.full_name), ' ', 1),
    'review', case when r.id is null then null else jsonb_build_object(
      'workshop_rating', r.workshop_rating, 'mechanic_rating', r.mechanic_rating,
      'comment', r.comment, 'created_at', r.created_at) end
  )
  from public.work_orders w
  left join public.profiles p on p.id = w.assigned_to
  left join public.reviews r on r.work_order_id = w.id
  where w.id = p_order and w.customer_id = public.current_customer_id()
$$;

-- My delivered orders still waiting for a review (for a reminder in the cabinet).
create or replace function public.my_unreviewed_orders()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', w.id, 'number_year', w.number_year, 'number', w.number,
    'vehicle_label', w.vehicle_label, 'delivered_at', w.delivered_at
  ) order by w.delivered_at desc), '[]'::jsonb)
  from public.work_orders w
  where w.customer_id = public.current_customer_id()
    and w.status = 'delivered'
    and w.delivered_at > now() - interval '60 days'
    and not exists (select 1 from public.reviews r where r.work_order_id = w.id)
$$;

create or replace function public.submit_review(p_order uuid, p_workshop integer, p_mechanic integer, p_comment text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_customer uuid := public.current_customer_id();
  v_order public.work_orders;
  v_id uuid;
begin
  if v_customer is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into v_order from public.work_orders where id = p_order and customer_id = v_customer;
  if not found then
    raise exception 'order not found' using errcode = 'P0002';
  end if;
  if v_order.status <> 'delivered' then
    raise exception 'order not delivered' using errcode = '22023';
  end if;
  if exists (select 1 from public.reviews where work_order_id = p_order) then
    raise exception 'already reviewed' using errcode = '23505';
  end if;
  insert into public.reviews (company_id, work_order_id, customer_id, mechanic_id, workshop_rating, mechanic_rating, comment)
  values (v_order.company_id, p_order, v_customer, v_order.assigned_to, p_workshop,
          case when v_order.assigned_to is null then null else p_mechanic end,
          nullif(btrim(p_comment), ''))
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Owner
-- ---------------------------------------------------------------------------

create or replace function public.set_review_public(p_id uuid, p_public boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.current_company_id() is null or public.current_user_role() <> 'owner' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.reviews
  set is_public = p_public, approved_at = case when p_public then now() else null end
  where id = p_id and company_id = public.current_company_id();
  if not found then
    raise exception 'review not found' using errcode = 'P0002';
  end if;
end;
$$;

-- Average ratings: the workshop and every mechanic (owner), or only my own (mechanic).
create or replace function public.review_ratings()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_company uuid := public.current_company_id();
  v_owner boolean := public.current_user_role() = 'owner';
begin
  if v_company is null or public.current_user_role() not in ('owner', 'mechanic') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'workshop', case when v_owner then (
      select jsonb_build_object('avg', round(avg(workshop_rating), 2), 'count', count(*))
      from public.reviews where company_id = v_company) end,
    'mechanics', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', m.id, 'full_name', m.full_name, 'avg', m.avg, 'count', m.count)
                       order by m.full_name)
      from (
        select p.id, p.full_name, round(avg(r.mechanic_rating), 2) as avg, count(r.mechanic_rating) as count
        from public.profiles p
        join public.reviews r on r.mechanic_id = p.id and r.mechanic_rating is not null
        where p.company_id = v_company and (v_owner or p.id = auth.uid())
        group by p.id, p.full_name
      ) m
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Public site: average (from 3 reviews) and owner-approved reviews only
-- ---------------------------------------------------------------------------
create or replace function public.public_site_info(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'company', jsonb_build_object('name', c.name, 'phone', c.phone, 'address', c.address, 'email', c.email),
    'accounts_enabled', s.accounts_enabled,
    'booking_enabled', s.enabled,
    'services', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sc.id, 'name', sc.name, 'name_ru', sc.name_ru,
        'description', sc.description, 'description_ru', sc.description_ru,
        'category', sc.category, 'unit', sc.unit,
        'price_cents', sc.price_cents, 'price_is_from', sc.price_is_from,
        'min_charge_cents', sc.min_charge_cents,
        'bookable', s.enabled and sc.bookable
      ) order by sc.sort_order, sc.name)
      from public.service_catalog sc
      where sc.company_id = c.id and sc.is_active and sc.category not in ('materials', 'other')
    ), '[]'::jsonb),
    'rental', (
      select jsonb_build_object(
        'cars', count(*),
        'daily_price_cents', min(f.daily_price_cents),
        'replacement_price_cents', min(f.replacement_price_cents),
        'deposit_cents', min(f.deposit_cents))
      from public.fleet_cars f
      where f.company_id = c.id and f.is_active
    ),
    'reviews', (
      select jsonb_build_object(
        'avg', case when count(*) >= 3 then round(avg(r.workshop_rating), 1) end,
        'count', count(*),
        'items', coalesce((
          select jsonb_agg(x.item order by x.created_at desc)
          from (
            select jsonb_build_object(
              'rating', pr.workshop_rating, 'comment', pr.comment, 'created_at', pr.created_at,
              'name', split_part(btrim(cu.name), ' ', 1)) as item, pr.created_at
            from public.reviews pr
            join public.customers cu on cu.id = pr.customer_id
            where pr.company_id = c.id and pr.is_public
            order by pr.created_at desc
            limit 6
          ) x
        ), '[]'::jsonb))
      from public.reviews r
      where r.company_id = c.id
    )
  )
  from public.booking_settings s
  join public.companies c on c.id = s.company_id
  where s.slug = lower(p_slug)
$$;

revoke execute on function public.my_order_review(uuid) from public, anon;
revoke execute on function public.my_unreviewed_orders() from public, anon;
revoke execute on function public.submit_review(uuid, integer, integer, text) from public, anon;
revoke execute on function public.set_review_public(uuid, boolean) from public, anon;
revoke execute on function public.review_ratings() from public, anon;
grant execute on function public.my_order_review(uuid) to authenticated;
grant execute on function public.my_unreviewed_orders() to authenticated;
grant execute on function public.submit_review(uuid, integer, integer, text) to authenticated;
grant execute on function public.set_review_public(uuid, boolean) to authenticated;
grant execute on function public.review_ratings() to authenticated;
revoke execute on function public.public_site_info(text) from public;
grant execute on function public.public_site_info(text) to anon, authenticated;
