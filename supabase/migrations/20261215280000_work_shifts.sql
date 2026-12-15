-- Step 21: every staff member sees the whole booking calendar, and staff
-- log their working time ("I'm at work" / "Leaving").
--
-- * appointments: all staff of the company can read them (only owner/admin
--   still create, change and delete them).
-- * work_shifts: one row per stay at work. Staff start and stop their own
--   shift through functions; only the owner sees everyone's shifts and can
--   correct them (forgot to stop the timer). A corrected shift remembers who
--   changed it and when.

drop policy "appointments_select" on public.appointments;
create policy "appointments_select" on public.appointments
  for select to authenticated
  using (company_id = (select public.current_company_id()));

create table public.work_shifts (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  started_at  timestamptz not null,
  ended_at    timestamptz,
  note        text check (char_length(note) <= 500),
  edited_by   uuid references public.profiles (id) on delete set null,
  edited_at   timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (ended_at is null or ended_at > started_at),
  check (ended_at is null or ended_at - started_at <= interval '24 hours')
);

-- At most one running timer per person.
create unique index work_shifts_one_open_idx on public.work_shifts (user_id) where ended_at is null;
create index work_shifts_user_started_idx on public.work_shifts (user_id, started_at);
create index work_shifts_company_idx on public.work_shifts (company_id);

create trigger work_shifts_set_updated_at
  before update on public.work_shifts
  for each row execute function public.set_updated_at();

-- The person must work in the shift's company.
create or replace function public.work_shifts_check_company()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles p where p.id = new.user_id and p.company_id = new.company_id) then
    raise exception 'user is not in this company' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger work_shifts_check_company
  before insert or update on public.work_shifts
  for each row execute function public.work_shifts_check_company();

alter table public.work_shifts enable row level security;

create policy "work_shifts_select_own_or_owner" on public.work_shifts
  for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (user_id = (select auth.uid()) or (select public.current_user_role()) = 'owner')
  );

-- No direct writes: everything goes through the functions below.
revoke all on table public.work_shifts from anon, authenticated;
grant select on table public.work_shifts to authenticated;

-- "I'm at work": starts the caller's timer (returns the running shift if there is one).
create or replace function public.start_shift()
returns public.work_shifts language plpgsql security definer set search_path = '' as $$
declare
  v_company uuid := public.current_company_id();
  v_row public.work_shifts;
begin
  if v_company is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into v_row from public.work_shifts where user_id = auth.uid() and ended_at is null;
  if found then
    return v_row;
  end if;
  insert into public.work_shifts (company_id, user_id, started_at)
  values (v_company, auth.uid(), now())
  returning * into v_row;
  return v_row;
end;
$$;

-- "Leaving": stops the caller's timer. A timer left running for more than
-- 24 hours cannot be closed this way; the owner corrects it.
create or replace function public.stop_shift()
returns public.work_shifts language plpgsql security definer set search_path = '' as $$
declare
  v_row public.work_shifts;
begin
  if public.current_company_id() is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into v_row from public.work_shifts where user_id = auth.uid() and ended_at is null for update;
  if not found then
    raise exception 'no running shift' using errcode = 'P0002';
  end if;
  if now() - v_row.started_at > interval '24 hours' then
    raise exception 'shift too long' using errcode = '22023';
  end if;
  update public.work_shifts set ended_at = now() where id = v_row.id returning * into v_row;
  return v_row;
end;
$$;

-- Owner: add (p_id null) or correct a shift of any staff member of the company.
create or replace function public.save_shift(
  p_user uuid, p_started_at timestamptz, p_ended_at timestamptz, p_note text default null, p_id uuid default null
)
returns public.work_shifts language plpgsql security definer set search_path = '' as $$
declare
  v_company uuid := public.current_company_id();
  v_row public.work_shifts;
begin
  if v_company is null or public.current_user_role() <> 'owner' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_ended_at is null and p_id is null then
    raise exception 'end time required' using errcode = '22023';
  end if;
  if p_started_at > now() or (p_ended_at is not null and p_ended_at > now() + interval '5 minutes') then
    raise exception 'time in the future' using errcode = '22023';
  end if;
  if p_id is null then
    insert into public.work_shifts (company_id, user_id, started_at, ended_at, note, edited_by, edited_at)
    values (v_company, p_user, p_started_at, p_ended_at, nullif(btrim(p_note), ''), auth.uid(), now())
    returning * into v_row;
  else
    update public.work_shifts
    set started_at = p_started_at, ended_at = p_ended_at, note = nullif(btrim(p_note), ''),
        edited_by = auth.uid(), edited_at = now()
    where id = p_id and company_id = v_company and user_id = p_user
    returning * into v_row;
    if not found then
      raise exception 'shift not found' using errcode = 'P0002';
    end if;
  end if;
  return v_row;
end;
$$;

create or replace function public.delete_shift(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.current_company_id() is null or public.current_user_role() <> 'owner' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  delete from public.work_shifts where id = p_id and company_id = public.current_company_id();
  if not found then
    raise exception 'shift not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.start_shift() from public, anon;
revoke execute on function public.stop_shift() from public, anon;
revoke execute on function public.save_shift(uuid, timestamptz, timestamptz, text, uuid) from public, anon;
revoke execute on function public.delete_shift(uuid) from public, anon;
revoke execute on function public.work_shifts_check_company() from public, anon, authenticated;
grant execute on function public.start_shift() to authenticated;
grant execute on function public.stop_shift() to authenticated;
grant execute on function public.save_shift(uuid, timestamptz, timestamptz, text, uuid) to authenticated;
grant execute on function public.delete_shift(uuid) to authenticated;
