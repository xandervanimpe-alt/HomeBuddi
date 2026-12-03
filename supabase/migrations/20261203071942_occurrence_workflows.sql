-- 0005: atomic workflows for completing and rescheduling occurrences.
-- Both are SECURITY INVOKER: row level security decides what the caller may touch.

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

-- Moves an occurrence to another date. The old row stays as 'rescheduled' (history).
-- Retry-safe: rescheduling an already rescheduled row returns the replacement row.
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
