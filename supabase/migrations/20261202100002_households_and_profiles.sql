-- 0002: profiles, households, membership, and the registration bootstrap

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 100),
  locale text not null default 'nl-BE' check (char_length(locale) between 2 and 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.validate_household_timezone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_valid_timezone(new.timezone) then
    raise exception 'Invalid IANA timezone: %', new.timezone using errcode = '22023';
  end if;
  return new;
end;
$$;

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  timezone text not null default 'Europe/Brussels',
  created_by uuid references public.profiles (id) on delete set null,
  -- Makes create_household() safe to retry: the same request id returns the same household.
  creation_request_id uuid unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger households_validate_timezone
  before insert or update of timezone on public.households
  for each row execute function public.validate_household_timezone();

create trigger households_set_updated_at
  before update on public.households
  for each row execute function public.set_updated_at();

create table public.household_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.household_role not null default 'member',
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Also the target of composite foreign keys from user-scoped tables.
  constraint household_members_user_household_key unique (user_id, household_id)
);

create index household_members_household_id_idx on public.household_members (household_id);

-- Phase 1: exactly one owner per household. Lifting this is a documented later decision.
create unique index household_members_one_owner_idx
  on public.household_members (household_id)
  where role = 'owner';

create trigger household_members_set_updated_at
  before update on public.household_members
  for each row execute function public.set_updated_at();

-- Client-callable household creation. Runs as definer because clients have no INSERT policy on these tables.
create or replace function public.create_household(
  p_name text,
  p_timezone text default 'Europe/Brussels',
  p_request_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_household_id uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  if p_request_id is not null then
    select h.id into v_household_id
    from public.households h
    where h.creation_request_id = p_request_id
      and h.created_by = v_uid;
    if found then
      return v_household_id;
    end if;
  end if;

  insert into public.households (name, timezone, created_by, creation_request_id)
  values (p_name, p_timezone, v_uid, p_request_id)
  returning id into v_household_id;

  insert into public.household_members (household_id, user_id, role)
  values (v_household_id, v_uid, 'owner');

  return v_household_id;
end;
$$;

-- Registration: every new auth user gets a profile and one household they own.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_household_name text;
  v_household_id uuid;
begin
  v_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(split_part(new.email, '@', 1), ''),
    'Gebruiker'
  );

  insert into public.profiles (id, display_name)
  values (new.id, left(v_name, 100))
  on conflict (id) do nothing;

  if not exists (select 1 from public.household_members m where m.user_id = new.id) then
    v_household_name := coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'household_name'), ''),
      'Mijn huis'
    );

    insert into public.households (name, created_by)
    values (left(v_household_name, 120), new.id)
    returning id into v_household_id;

    insert into public.household_members (household_id, user_id, role)
    values (v_household_id, new.id, 'owner');
  end if;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
