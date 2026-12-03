-- 0011: room dashboard and cleaning checklists.
-- Additive only: no table is dropped, no existing row is changed beyond column defaults.
-- Not applied to any remote project; apply with `supabase db push` after review.

-- 1. Routine type: a cleaning task is either a daily or a two-weekly routine.
create type public.routine_type as enum ('daily', 'biweekly');

-- 2. Rooms: icon for the tile, archived_at instead of deletion (history stays linked).
alter table public.rooms
  add column icon text not null default 'home' check (char_length(icon) between 1 and 40),
  add column archived_at timestamptz;

create index rooms_household_active_idx on public.rooms (household_id, sort_order) where archived_at is null;

-- 3. Tasks: routine type and manual ordering.
alter table public.tasks
  add column routine_type public.routine_type,
  add column sort_order integer not null default 0;

create index tasks_room_routine_idx on public.tasks (room_id, routine_type) where archived_at is null;

-- 4. Checklist steps of a routine. Steps are archived, never deleted, because completions point at them.
-- Position is not unique: reordering is several single-row updates, and a unique index would fail mid-way.
create table public.routine_steps (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  task_id uuid not null,
  position integer not null check (position >= 0),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  explanation text check (explanation is null or char_length(explanation) <= 1000),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint routine_steps_id_household_key unique (id, household_id),
  constraint routine_steps_task_fk foreign key (task_id, household_id)
    references public.tasks (id, household_id) on delete restrict
);

create index routine_steps_task_idx on public.routine_steps (task_id);

create trigger routine_steps_set_updated_at
  before update on public.routine_steps
  for each row execute function public.set_updated_at();

-- 5. Ticked steps. One active tick per step per calendar day (household timezone).
-- Unticking sets unticked_at instead of deleting the row, so the history of ticks is kept.
create table public.step_completions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  step_id uuid not null,
  completed_on date not null,
  completed_by uuid references public.profiles (id) on delete set null,
  unticked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint step_completions_step_fk foreign key (step_id, household_id)
    references public.routine_steps (id, household_id) on delete restrict
);

-- At most one active tick per step per day. An unticked row no longer blocks a new tick.
create unique index step_completions_one_active_tick_key
  on public.step_completions (step_id, completed_on)
  where unticked_at is null;

create index step_completions_household_day_idx on public.step_completions (household_id, completed_on);

-- 6. Supply items per room: free-text, informational, editable without touching other rooms.
create table public.room_supply_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  room_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint room_supply_items_id_household_key unique (id, household_id),
  constraint room_supply_items_room_fk foreign key (room_id, household_id)
    references public.rooms (id, household_id) on delete cascade
);

create index room_supply_items_room_idx on public.room_supply_items (room_id, position);

create trigger room_supply_items_set_updated_at
  before update on public.room_supply_items
  for each row execute function public.set_updated_at();

-- 7. Row level security. Same rule as the existing tables: members of the household only.
alter table public.routine_steps enable row level security;
alter table public.step_completions enable row level security;
alter table public.room_supply_items enable row level security;

create policy routine_steps_select on public.routine_steps for select to authenticated
  using (public.is_household_member(household_id));
create policy routine_steps_insert on public.routine_steps for insert to authenticated
  with check (public.is_household_member(household_id));
create policy routine_steps_update on public.routine_steps for update to authenticated
  using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
-- No DELETE policy: steps are archived.

create policy step_completions_select on public.step_completions for select to authenticated
  using (public.is_household_member(household_id));
create policy step_completions_insert on public.step_completions for insert to authenticated
  with check (public.is_household_member(household_id));
create policy step_completions_update on public.step_completions for update to authenticated
  using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
-- No DELETE policy: history is kept.

create policy room_supply_items_select on public.room_supply_items for select to authenticated
  using (public.is_household_member(household_id));
create policy room_supply_items_insert on public.room_supply_items for insert to authenticated
  with check (public.is_household_member(household_id));
create policy room_supply_items_update on public.room_supply_items for update to authenticated
  using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
create policy room_supply_items_delete on public.room_supply_items for delete to authenticated
  using (public.has_household_role(household_id, 'admin'));

-- 8. Privileges. The blanket grant in 0007 ran before these tables existed; grant them explicitly.
grant select, insert, update, delete on public.routine_steps to authenticated;
grant select, insert on public.step_completions to authenticated;
-- Clients may change only unticked_at; the day, the step and the household are fixed once written.
grant update (unticked_at) on public.step_completions to authenticated;
grant select, insert, update, delete on public.room_supply_items to authenticated;
grant all on public.routine_steps, public.step_completions, public.room_supply_items to service_role;
