-- 0007: row level security and privileges.
-- Rule: a user may only touch rows whose household they are a member of.
-- Roles: owner (3) > admin (2) > member (1). Owners can delete households; admins manage reference data and delete rows;
-- members work with tasks and occurrences. History tables (occurrences, completions, schedules) have no client DELETE.

create or replace function public.has_household_role(p_household_id uuid, p_min_role public.household_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.household_members m
    where m.household_id = p_household_id
      and m.user_id = auth.uid()
      and (case m.role when 'owner' then 3 when 'admin' then 2 else 1 end)
          >= (case p_min_role when 'owner' then 3 when 'admin' then 2 else 1 end)
  );
$$;

create or replace function public.is_household_member(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_household_role(p_household_id, 'member');
$$;

create or replace function public.shares_household_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.household_members a
    join public.household_members b on b.household_id = a.household_id
    where a.user_id = auth.uid()
      and b.user_id = p_user_id
  );
$$;

-- Enable RLS on every table. A later migration that adds a table must do the same.
alter table public.profiles enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.rooms enable row level security;
alter table public.assets enable row level security;
alter table public.supplies enable row level security;
alter table public.tasks enable row level security;
alter table public.task_schedules enable row level security;
alter table public.task_occurrences enable row level security;
alter table public.task_completions enable row level security;
alter table public.task_supplies enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.notifications enable row level security;

-- profiles: own row, plus people who share a household with you
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_household_with(id));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- households: members read; admins update; owners delete. Creation goes through create_household().
create policy households_select on public.households for select to authenticated
  using (public.is_household_member(id));
create policy households_update on public.households for update to authenticated
  using (public.has_household_role(id, 'admin')) with check (public.has_household_role(id, 'admin'));
create policy households_delete on public.households for delete to authenticated
  using (public.has_household_role(id, 'owner'));

-- household_members: members see the roster. Membership changes are not client-writable in phase 1.
create policy household_members_select on public.household_members for select to authenticated
  using (public.is_household_member(household_id));

-- rooms
create policy rooms_select on public.rooms for select to authenticated
  using (public.is_household_member(household_id));
create policy rooms_insert on public.rooms for insert to authenticated
  with check (public.is_household_member(household_id));
create policy rooms_update on public.rooms for update to authenticated
  using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
create policy rooms_delete on public.rooms for delete to authenticated
  using (public.has_household_role(household_id, 'admin'));

-- assets
create policy assets_select on public.assets for select to authenticated
  using (public.is_household_member(household_id));
create policy assets_insert on public.assets for insert to authenticated
  with check (public.is_household_member(household_id));
create policy assets_update on public.assets for update to authenticated
  using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
create policy assets_delete on public.assets for delete to authenticated
  using (public.has_household_role(household_id, 'admin'));

-- supplies
create policy supplies_select on public.supplies for select to authenticated
  using (public.is_household_member(household_id));
create policy supplies_insert on public.supplies for insert to authenticated
  with check (public.is_household_member(household_id));
create policy supplies_update on public.supplies for update to authenticated
  using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
create policy supplies_delete on public.supplies for delete to authenticated
  using (public.has_household_role(household_id, 'admin'));

-- tasks: archived instead of deleted (hard delete is restricted by history anyway)
create policy tasks_select on public.tasks for select to authenticated
  using (public.is_household_member(household_id));
create policy tasks_insert on public.tasks for insert to authenticated
  with check (public.is_household_member(household_id));
create policy tasks_update on public.tasks for update to authenticated
  using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
create policy tasks_delete on public.tasks for delete to authenticated
  using (public.has_household_role(household_id, 'admin'));

-- task_schedules: no DELETE; replacing a schedule sets ended_at
create policy task_schedules_select on public.task_schedules for select to authenticated
  using (public.is_household_member(household_id));
create policy task_schedules_insert on public.task_schedules for insert to authenticated
  with check (public.is_household_member(household_id));
create policy task_schedules_update on public.task_schedules for update to authenticated
  using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));

-- task_occurrences: no DELETE; status changes are history
create policy task_occurrences_select on public.task_occurrences for select to authenticated
  using (public.is_household_member(household_id));
create policy task_occurrences_insert on public.task_occurrences for insert to authenticated
  with check (public.is_household_member(household_id));
create policy task_occurrences_update on public.task_occurrences for update to authenticated
  using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));

-- task_completions: append-only for clients; the completer must be the caller (or unset for system rows)
create policy task_completions_select on public.task_completions for select to authenticated
  using (public.is_household_member(household_id));
create policy task_completions_insert on public.task_completions for insert to authenticated
  with check (public.is_household_member(household_id) and (completed_by = auth.uid() or completed_by is null));

-- task_supplies: members manage the links
create policy task_supplies_select on public.task_supplies for select to authenticated
  using (public.is_household_member(household_id));
create policy task_supplies_insert on public.task_supplies for insert to authenticated
  with check (public.is_household_member(household_id));
create policy task_supplies_update on public.task_supplies for update to authenticated
  using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
create policy task_supplies_delete on public.task_supplies for delete to authenticated
  using (public.is_household_member(household_id));

-- notification_preferences: strictly per user, and only inside a household you belong to
create policy notification_preferences_select on public.notification_preferences for select to authenticated
  using (user_id = auth.uid() and public.is_household_member(household_id));
create policy notification_preferences_insert on public.notification_preferences for insert to authenticated
  with check (user_id = auth.uid() and public.is_household_member(household_id));
create policy notification_preferences_update on public.notification_preferences for update to authenticated
  using (user_id = auth.uid() and public.is_household_member(household_id))
  with check (user_id = auth.uid() and public.is_household_member(household_id));
create policy notification_preferences_delete on public.notification_preferences for delete to authenticated
  using (user_id = auth.uid() and public.is_household_member(household_id));

-- notifications: users read their own and mark them read. Creation is server-side only (service role).
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = auth.uid() and public.is_household_member(household_id));
create policy notifications_update_read on public.notifications for update to authenticated
  using (user_id = auth.uid() and public.is_household_member(household_id))
  with check (user_id = auth.uid() and public.is_household_member(household_id));

-- Privileges. RLS still applies on top of these grants.
revoke all on all tables in schema public from anon;
revoke all on all tables in schema public from authenticated;
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;

-- Functions: default is executable by PUBLIC, so start from zero and grant what clients need.
revoke execute on all functions in schema public from public;
revoke execute on all functions in schema public from anon;
grant execute on function public.create_household(text, text, uuid) to authenticated;
grant execute on function public.complete_occurrence(uuid, integer, text, timestamptz) to authenticated;
grant execute on function public.reschedule_occurrence(uuid, date) to authenticated;
grant execute on function public.has_household_role(uuid, public.household_role) to authenticated, service_role;
grant execute on function public.is_household_member(uuid) to authenticated, service_role;
grant execute on function public.shares_household_with(uuid) to authenticated, service_role;
grant execute on function public.is_valid_timezone(text) to authenticated, service_role;
grant execute on function public.is_valid_weekday_set(smallint[]) to authenticated, service_role;
