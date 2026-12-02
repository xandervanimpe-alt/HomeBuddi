-- 0001: enums and generic helpers shared by all later migrations

create type public.household_role as enum ('owner', 'admin', 'member');
create type public.schedule_mode as enum ('FIXED', 'AFTER_COMPLETION');
create type public.interval_unit as enum ('day', 'week', 'month', 'year');
create type public.task_category as enum ('cleaning', 'maintenance', 'routine');
create type public.occurrence_status as enum ('scheduled', 'completed', 'skipped', 'rescheduled', 'cancelled');
create type public.notification_type as enum ('occurrence_due', 'occurrence_overdue', 'weekly_summary');

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.is_valid_timezone(p_tz text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz);
$$;

-- ISO weekdays: 1 = Monday ... 7 = Sunday. NULL means "not used".
create or replace function public.is_valid_weekday_set(p_days smallint[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_days is null
      or (
        cardinality(p_days) between 1 and 7
        and p_days <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]
        and (select count(distinct d) from unnest(p_days) as d) = cardinality(p_days)
      );
$$;
