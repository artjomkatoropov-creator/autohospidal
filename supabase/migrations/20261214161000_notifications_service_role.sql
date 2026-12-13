-- The send-notification Edge Function (service role) records the result of
-- a send. Only status/error/sent_at may change, nothing else.
grant select on table public.notifications to service_role;
grant update (status, error, sent_at) on table public.notifications to service_role;
