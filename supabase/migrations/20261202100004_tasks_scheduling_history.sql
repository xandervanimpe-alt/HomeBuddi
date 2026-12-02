-- 0004: tasks, schedules, occurrences, completions, and task-supply links
--
-- Model summary:
--   tasks              what must be done (definition, no dates)
--   task_schedules     how often (one active schedule per task; old ones are kept with ended_at)
--   task_occurrences   one concrete due instance; rescheduling creates a new row and keeps the old one
--   task_completions   immutable record that an occurrence was done (or an ad-hoc completion)

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text check (description is null or char_length(description) <= 5000),
  category public.task_category not null,
  room_id uuid,
  asset_id uuid,
  estimated_minutes integer check (estimated_minutes is null or estimated_minutes between 1 and 1440),
  created_by uuid references public.profiles (id) on delete set null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tasks_id_household_key unique (id, household_id),
  constraint tasks_room_fk foreign key (room_id, household_id)
    references public.rooms (id, household_id) on delete set null (room_id),
  constraint tasks_asset_fk foreign key (asset_id, household_id)
    references public.assets (id, household_id) on delete set null (asset_id)
);

create index tasks_household_id_idx on public.tasks (household_id);
create index tasks_room_id_idx on public.tasks (room_id);
create index tasks_asset_id_idx on public.tasks (asset_id);

create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

create table public.task_schedules (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  task_id uuid not null,
  mode public.schedule_mode not null,
  -- "every N units": every 1 week, every 2 weeks, every 3 months, every 6 months, every 1 year, ...
  interval_count integer not null default 1 check (interval_count between 1 and 366),
  interval_unit public.interval_unit not null,
  -- Multiple fixed weekdays (ISO 1 = Mon .. 7 = Sun). NULL with unit 'week' = weekday of start_date.
  weekdays smallint[] check (public.is_valid_weekday_set(weekdays)),
  -- Monthly/yearly fixed day. NULL = day of start_date. Days 29-31 clamp to month end.
  day_of_month smallint check (day_of_month between 1 and 31),
  start_date date not null,
  end_date date,
  -- Set when this schedule is replaced by a new one. Replaced schedules are kept for history.
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint task_schedules_id_task_key unique (id, task_id),
  constraint task_schedules_task_fk foreign key (task_id, household_id)
    references public.tasks (id, household_id) on delete restrict,
  constraint task_schedules_end_after_start check (end_date is null or end_date >= start_date),
  constraint task_schedules_weekdays_need_week check (weekdays is null or interval_unit = 'week'),
  constraint task_schedules_day_of_month_need_month
    check (day_of_month is null or interval_unit in ('month', 'year')),
  constraint task_schedules_after_completion_is_plain
    check (mode = 'FIXED' or (weekdays is null and day_of_month is null))
);

create index task_schedules_task_id_idx on public.task_schedules (task_id);
create index task_schedules_household_id_idx on public.task_schedules (household_id);

create unique index task_schedules_one_active_per_task
  on public.task_schedules (task_id)
  where ended_at is null;

create trigger task_schedules_set_updated_at
  before update on public.task_schedules
  for each row execute function public.set_updated_at();

create table public.task_occurrences (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  task_id uuid not null,
  -- NULL = ad-hoc occurrence not produced by a schedule
  schedule_id uuid,
  -- The date the schedule originally produced. Never changes; used to prevent duplicate generation.
  original_due_date date not null,
  -- The date currently planned.
  due_date date not null,
  status public.occurrence_status not null default 'scheduled',
  -- Set on the new row created by a reschedule; points to the row it replaced.
  rescheduled_from_id uuid,
  status_changed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint task_occurrences_id_task_key unique (id, task_id),
  constraint task_occurrences_id_household_key unique (id, household_id),
  constraint task_occurrences_task_fk foreign key (task_id, household_id)
    references public.tasks (id, household_id) on delete restrict,
  constraint task_occurrences_schedule_fk foreign key (schedule_id, task_id)
    references public.task_schedules (id, task_id) on delete restrict,
  constraint task_occurrences_rescheduled_from_fk foreign key (rescheduled_from_id, task_id)
    references public.task_occurrences (id, task_id) on delete restrict,
  constraint task_occurrences_not_self_reference
    check (rescheduled_from_id is null or rescheduled_from_id <> id)
);

-- Duplicate prevention 1: one live occurrence per task per date.
create unique index task_occurrences_no_duplicate_due_date
  on public.task_occurrences (task_id, due_date)
  where status in ('scheduled', 'completed', 'skipped');

-- Duplicate prevention 2: a schedule produces each original date at most once.
-- Rescheduled rows are excluded so the replacement row can carry the same original date.
-- Cancelled rows are included so a cancelled occurrence is not generated again.
create unique index task_occurrences_no_duplicate_origin
  on public.task_occurrences (schedule_id, original_due_date)
  where schedule_id is not null and status <> 'rescheduled';

create index task_occurrences_household_due_idx
  on public.task_occurrences (household_id, due_date)
  where status = 'scheduled';

create index task_occurrences_task_id_idx on public.task_occurrences (task_id);
create index task_occurrences_schedule_id_idx on public.task_occurrences (schedule_id);
create index task_occurrences_rescheduled_from_idx on public.task_occurrences (rescheduled_from_id);

create trigger task_occurrences_set_updated_at
  before update on public.task_occurrences
  for each row execute function public.set_updated_at();

create table public.task_completions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  task_id uuid not null,
  -- NULL = ad-hoc completion without a planned occurrence
  occurrence_id uuid,
  completed_by uuid,
  completed_at timestamptz not null default now(),
  -- Calendar date in the household timezone at completion time. Drives interval recalculation.
  completed_on date not null,
  minutes_spent integer check (minutes_spent is null or minutes_spent between 1 and 1440),
  notes text check (notes is null or char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  constraint task_completions_task_fk foreign key (task_id, household_id)
    references public.tasks (id, household_id) on delete restrict,
  constraint task_completions_occurrence_fk foreign key (occurrence_id, task_id)
    references public.task_occurrences (id, task_id) on delete restrict,
  constraint task_completions_member_fk foreign key (completed_by, household_id)
    references public.household_members (user_id, household_id) on delete set null (completed_by)
);

-- At most one completion per occurrence (makes complete_occurrence() retry-safe).
create unique index task_completions_one_per_occurrence
  on public.task_completions (occurrence_id)
  where occurrence_id is not null;

create index task_completions_household_id_idx on public.task_completions (household_id);
create index task_completions_task_completed_idx on public.task_completions (task_id, completed_at desc);
create index task_completions_completed_by_idx on public.task_completions (completed_by, household_id);

create table public.task_supplies (
  household_id uuid not null references public.households (id) on delete cascade,
  task_id uuid not null,
  supply_id uuid not null,
  quantity_note text check (quantity_note is null or char_length(quantity_note) <= 200),
  created_at timestamptz not null default now(),
  primary key (task_id, supply_id),
  constraint task_supplies_task_fk foreign key (task_id, household_id)
    references public.tasks (id, household_id) on delete cascade,
  constraint task_supplies_supply_fk foreign key (supply_id, household_id)
    references public.supplies (id, household_id) on delete cascade
);

create index task_supplies_household_id_idx on public.task_supplies (household_id);
create index task_supplies_supply_id_idx on public.task_supplies (supply_id);
