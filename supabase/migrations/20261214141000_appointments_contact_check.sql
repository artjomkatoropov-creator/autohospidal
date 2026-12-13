-- Fix: with contact_name NULL the old check evaluated to NULL and passed.
-- A booking must have a customer or a non-empty contact name.
alter table public.appointments drop constraint appointments_check1;
alter table public.appointments add constraint appointments_customer_or_contact
  check (customer_id is not null or coalesce(char_length(btrim(contact_name)), 0) > 0);
