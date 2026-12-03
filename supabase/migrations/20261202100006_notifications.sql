-- 0006: notification preferences and notification records.
-- Delivery (email, push) is out of scope for phase 1; these tables store intent and state.

create table public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null,
  in_app_enabled boolean not null default true,
  email_enabled boolean not null default false,
  push_enabled boolean not null default false,
  reminder_lead_minutes integer not null default 0 check (reminder_lead_minutes between 0 and 10080),
  daily_digest_time time,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notification_preferences_household_user_key unique (household_id, user_id),
  constraint notification_preferences_member_fk foreign key (user_id, household_id)
    references public.household_members (user_id, household_id) on delete cascade
);

create trigger notification_preferences_set_updated_at
  before update on public.notification_preferences
  for each row execute function public.set_updated_at();

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null,
  occurrence_id uuid,
  type public.notification_type not null,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  body text check (body is null or char_length(body) <= 2000),
  scheduled_for timestamptz not null,
  sent_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notifications_member_fk foreign key (user_id, household_id)
    references public.household_members (user_id, household_id) on delete cascade,
  constraint notifications_occurrence_fk foreign key (occurrence_id, household_id)
    references public.task_occurrences (id, household_id) on delete cascade
);

-- One notification of a given type per user per occurrence (retry-safe generation).
create unique index notifications_dedupe_key
  on public.notifications (user_id, occurrence_id, type)
  where occurrence_id is not null;

create index notifications_user_household_idx on public.notifications (user_id, household_id, scheduled_for);
create index notifications_household_id_idx on public.notifications (household_id);

create trigger notifications_set_updated_at
  before update on public.notifications
  for each row execute function public.set_updated_at();
