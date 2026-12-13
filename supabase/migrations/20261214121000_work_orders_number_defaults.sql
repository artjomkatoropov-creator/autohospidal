-- number and number_year are always set by the work_orders_before_write
-- trigger; defaults only tell the generated types that the app may omit them.
alter table public.work_orders alter column number_year set default 0;
alter table public.work_orders alter column number set default 0;
