-- Step 8: customer notifications ("your car is ready").
--
-- Two ways to send:
--   * manual: staff opens their own email/SMS app with the prepared text
--     (works without any email service) → stored as status 'manual';
--   * service: the send-notification Edge Function sends the email
--     (needs RESEND_API_KEY + NOTIFY_FROM_EMAIL secrets) → 'queued' then
--     'sent' or 'failed'. Only the function (service role) changes status.
--
-- Access: whoever may see the order may see and create its notifications
-- (owner/admin, or the mechanic assigned to the order).
-- GDPR: recipient and text are personal data, deleted with the customer.

create table public.notifications (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies (id) on delete cascade,
  customer_id    uuid not null,
  work_order_id  uuid,
  template       text not null default 'order_ready' check (template in ('order_ready')),
  channel        text not null check (channel in ('email', 'sms')),
  language       text not null default 'et' check (language in ('et', 'ru', 'en')),
  recipient      text not null check (char_length(recipient) between 3 and 254),
  subject        text check (char_length(subject) <= 200),
  body           text not null check (char_length(body) between 1 and 2000),
  status         text not null check (status in ('manual', 'queued', 'sent', 'failed')),
  error          text check (char_length(error) <= 500),
  sent_at        timestamptz,
  created_by     uuid default auth.uid() references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  foreign key (customer_id, company_id)
    references public.customers (id, company_id) on delete cascade,
  foreign key (work_order_id, company_id)
    references public.work_orders (id, company_id) on delete set null (work_order_id)
);

create index notifications_order_idx on public.notifications (work_order_id, created_at desc);
create index notifications_customer_idx on public.notifications (customer_id);

create trigger notifications_set_updated_at
  before update on public.notifications
  for each row execute function public.set_updated_at();

-- Messages go only to the customer's own email/phone and only about
-- their own order (the company sender can't be used to mail anyone else).
-- Manual sends are "sent" the moment staff opens their mail/SMS app.
create or replace function public.notifications_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  c public.customers;
begin
  select * into c from public.customers where id = new.customer_id and company_id = new.company_id;
  if not found
     or (new.channel = 'email' and lower(new.recipient) is distinct from lower(c.email))
     or (new.channel = 'sms' and new.recipient is distinct from c.phone) then
    raise exception 'recipient must be the customer''s own contact' using errcode = '23514';
  end if;
  if new.work_order_id is not null and not exists (
    select 1 from public.work_orders where id = new.work_order_id and customer_id = new.customer_id
  ) then
    raise exception 'order belongs to another customer' using errcode = '23514';
  end if;
  new.sent_at := case when new.status = 'manual' then now() end;
  new.error := null;
  return new;
end;
$$;

create trigger notifications_before_insert
  before insert on public.notifications
  for each row execute function public.notifications_before_insert();

revoke all on table public.notifications from anon, authenticated;
grant select on table public.notifications to authenticated;
grant insert (company_id, customer_id, work_order_id, template, channel, language,
              recipient, subject, body, status)
  on table public.notifications to authenticated;

alter table public.notifications enable row level security;

create policy "notifications_select" on public.notifications
  for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and ((select public.is_manager()) or public.can_view_work_order(work_order_id))
  );

create policy "notifications_insert" on public.notifications
  for insert to authenticated
  with check (
    company_id = (select public.current_company_id())
    and status in ('manual', 'queued')
    and ((select public.is_manager()) or public.can_view_work_order(work_order_id))
  );
