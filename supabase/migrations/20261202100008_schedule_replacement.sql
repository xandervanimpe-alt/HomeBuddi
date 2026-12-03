-- 0008: atomic replacement of a task's active schedule.
-- Ends the current schedule and inserts the new one in a single transaction, so a task is never left without
-- an active schedule because a second statement failed. The old schedule row is kept (history).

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

grant execute on function public.replace_task_schedule(uuid, public.schedule_mode, integer, public.interval_unit, smallint[], smallint, date, date) to authenticated;
