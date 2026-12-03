-- 0010: function privileges. On Supabase the default privileges grant EXECUTE on new public functions to
-- anon and authenticated. Start from none and grant only what clients and RLS policies need.

revoke execute on all functions in schema public from public, anon, authenticated;

-- Future functions created by the postgres role do not get client execute rights by default.
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- RLS policies run as authenticated and call these helpers.
grant execute on function public.has_household_role(uuid, public.household_role) to authenticated, service_role;
grant execute on function public.is_household_member(uuid) to authenticated, service_role;
grant execute on function public.shares_household_with(uuid) to authenticated, service_role;
grant execute on function public.is_valid_timezone(text) to authenticated, service_role;
grant execute on function public.is_valid_weekday_set(smallint[]) to authenticated, service_role;

-- Client-callable workflow functions.
grant execute on function public.create_household(text, text, uuid) to authenticated;
grant execute on function public.complete_occurrence(uuid, integer, text, timestamptz) to authenticated;
grant execute on function public.reschedule_occurrence(uuid, date) to authenticated;
grant execute on function public.cancel_occurrence(uuid) to authenticated;
grant execute on function public.replace_task_schedule(uuid, public.schedule_mode, integer, public.interval_unit, smallint[], smallint, date, date) to authenticated;

-- Trigger functions and handle_new_user are run by the database, not called by clients: no grants.
