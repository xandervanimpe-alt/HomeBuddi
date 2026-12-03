-- 0009: writes to occurrences, completions and schedules go through the workflow functions only.
--
-- Before this migration, row level security let any household member update an occurrence's status or dates,
-- insert a completion with a chosen date, and change a replaced (historical) schedule, all without the workflow
-- functions. The triggers below reject those writes for every role, including the service role, unless the
-- statement comes from one of the workflow functions. Those functions set homebuddi.workflow for their transaction.
--
-- A client cannot set this variable: PostgREST only exposes functions in the public schema, and none of them
-- sets it except the workflow functions defined here.

-- ---------------------------------------------------------------------------
-- Guards
-- ---------------------------------------------------------------------------

create or replace function public.guard_occurrence_writes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_setting('homebuddi.workflow', true) = 'on' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'scheduled' or new.rescheduled_from_id is not null then
      raise exception 'New occurrences start as scheduled; status changes go through the workflow functions'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if (new.status, new.due_date, new.original_due_date, new.schedule_id, new.task_id, new.household_id,
      new.rescheduled_from_id, new.status_changed_at)
     is distinct from
     (old.status, old.due_date, old.original_due_date, old.schedule_id, old.task_id, old.household_id,
      old.rescheduled_from_id, old.status_changed_at) then
    raise exception 'Occurrence status and dates change only through the workflow functions'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger task_occurrences_guard
  before insert or update on public.task_occurrences
  for each row execute function public.guard_occurrence_writes();

create or replace function public.guard_schedule_writes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.ended_at is not null then
    raise exception 'A replaced schedule is history and cannot change' using errcode = '42501';
  end if;
  if current_setting('homebuddi.workflow', true) = 'on' then
    return new;
  end if;
  raise exception 'Schedules change only through replace_task_schedule()' using errcode = '42501';
end;
$$;

create trigger task_schedules_guard
  before insert or update on public.task_schedules
  for each row execute function public.guard_schedule_writes();

create or replace function public.guard_completion_writes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_setting('homebuddi.workflow', true) = 'on' then
    return new;
  end if;
  raise exception 'Completions are recorded through complete_occurrence()' using errcode = '42501';
end;
$$;

create trigger task_completions_guard
  before insert on public.task_completions
  for each row execute function public.guard_completion_writes();

-- ---------------------------------------------------------------------------
-- Workflow functions: each sets the flag for its transaction, then does its work.
-- ---------------------------------------------------------------------------

create or replace function public.complete_occurrence(
  p_occurrence_id uuid,
  p_minutes_spent integer default null,
  p_notes text default null,
  p_completed_at timestamptz default now()
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_occ public.task_occurrences%rowtype;
  v_tz text;
  v_completion_id uuid;
begin
  perform set_config('homebuddi.workflow', 'on', true);

  select * into v_occ
  from public.task_occurrences
  where id = p_occurrence_id
  for update;

  if not found then
    raise exception 'Occurrence not found or not accessible' using errcode = 'P0002';
  end if;

  -- Retry-safe: a second call returns the completion that already exists.
  select c.id into v_completion_id
  from public.task_completions c
  where c.occurrence_id = p_occurrence_id;

  if found then
    return v_completion_id;
  end if;

  if v_occ.status <> 'scheduled' then
    raise exception 'Occurrence in status % cannot be completed', v_occ.status using errcode = '22023';
  end if;

  select h.timezone into v_tz
  from public.households h
  where h.id = v_occ.household_id;

  insert into public.task_completions (
    household_id, task_id, occurrence_id, completed_by,
    completed_at, completed_on, minutes_spent, notes
  )
  values (
    v_occ.household_id, v_occ.task_id, p_occurrence_id, v_uid,
    p_completed_at, (p_completed_at at time zone v_tz)::date, p_minutes_spent, p_notes
  )
  returning id into v_completion_id;

  update public.task_occurrences
  set status = 'completed', status_changed_at = now()
  where id = p_occurrence_id;

  return v_completion_id;
end;
$$;

create or replace function public.reschedule_occurrence(
  p_occurrence_id uuid,
  p_new_due_date date
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_occ public.task_occurrences%rowtype;
  v_new_id uuid;
begin
  perform set_config('homebuddi.workflow', 'on', true);

  select * into v_occ
  from public.task_occurrences
  where id = p_occurrence_id
  for update;

  if not found then
    raise exception 'Occurrence not found or not accessible' using errcode = 'P0002';
  end if;

  if v_occ.status = 'rescheduled' then
    select o.id into v_new_id
    from public.task_occurrences o
    where o.rescheduled_from_id = p_occurrence_id;

    if found then
      return v_new_id;
    end if;
    raise exception 'Occurrence was rescheduled without a replacement' using errcode = '22023';
  end if;

  if v_occ.status <> 'scheduled' then
    raise exception 'Occurrence in status % cannot be rescheduled', v_occ.status using errcode = '22023';
  end if;

  if p_new_due_date = v_occ.due_date then
    return p_occurrence_id;
  end if;

  update public.task_occurrences
  set status = 'rescheduled', status_changed_at = now()
  where id = p_occurrence_id;

  insert into public.task_occurrences (
    household_id, task_id, schedule_id, original_due_date, due_date, status, rescheduled_from_id
  )
  values (
    v_occ.household_id, v_occ.task_id, v_occ.schedule_id, v_occ.original_due_date,
    p_new_due_date, 'scheduled', p_occurrence_id
  )
  returning id into v_new_id;

  return v_new_id;
end;
$$;

create or replace function public.replace_task_schedule(
  p_task_id uuid,
  p_mode public.schedule_mode,
  p_interval_count integer,
  p_interval_unit public.interval_unit,
  p_weekdays smallint[],
  p_day_of_month smallint,
  p_start_date date,
  p_end_date date
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_household_id uuid;
  v_new_id uuid;
begin
  perform set_config('homebuddi.workflow', 'on', true);

  -- The task must exist and be visible to the caller. Its household is taken from the task, never from the caller.
  select t.household_id into v_household_id
  from public.tasks t
  where t.id = p_task_id;

  if not found then
    raise exception 'Task not found or not accessible' using errcode = 'P0002';
  end if;

  -- Serialize concurrent replacements for the same task.
  perform 1
  from public.task_schedules s
  where s.task_id = p_task_id and s.ended_at is null
  for update;

  update public.task_schedules
  set ended_at = now()
  where task_id = p_task_id and ended_at is null;

  insert into public.task_schedules (
    household_id, task_id, mode, interval_count, interval_unit,
    weekdays, day_of_month, start_date, end_date
  )
  values (
    v_household_id, p_task_id, p_mode, p_interval_count, p_interval_unit,
    p_weekdays, p_day_of_month, p_start_date, p_end_date
  )
  returning id into v_new_id;

  return v_new_id;
end;
$$;

-- Cancelling an occurrence was a direct table update in the service. It is now a workflow function.
create or replace function public.cancel_occurrence(p_occurrence_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status public.occurrence_status;
begin
  perform set_config('homebuddi.workflow', 'on', true);

  select o.status into v_status
  from public.task_occurrences o
  where o.id = p_occurrence_id
  for update;

  if not found then
    raise exception 'Occurrence not found or not accessible' using errcode = 'P0002';
  end if;

  if v_status <> 'scheduled' then
    raise exception 'Occurrence in status % cannot be cancelled', v_status using errcode = '22023';
  end if;

  update public.task_occurrences
  set status = 'cancelled', status_changed_at = now()
  where id = p_occurrence_id;
end;
$$;

-- Functions default to PUBLIC; start from none and grant only what clients need.
revoke execute on function public.cancel_occurrence(uuid) from public, anon;
grant execute on function public.cancel_occurrence(uuid) to authenticated;
