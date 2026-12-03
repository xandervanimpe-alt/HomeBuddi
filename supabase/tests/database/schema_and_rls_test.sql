-- Database tests for phase 1a: schema constraints, workflows, and row level security.
-- Runs as the superuser; switches to the authenticated/anon roles to exercise RLS.

create schema if not exists test_helpers;
grant usage on schema test_helpers to anon, authenticated;

create or replace function test_helpers.as_user(p_uid uuid)
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), false);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, false);
  if p_uid is null then
    execute 'set role anon';
  else
    execute 'set role authenticated';
  end if;
end;
$$;

create or replace function test_helpers.as_superuser()
returns void
language plpgsql
as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', false);
  perform set_config('request.jwt.claims', '', false);
end;
$$;

create or replace function test_helpers.assert_eq(p_actual text, p_expected text, p_label text)
returns void
language plpgsql
as $$
begin
  if p_actual is distinct from p_expected then
    raise exception 'FAIL: % (expected %, got %)', p_label, p_expected, p_actual;
  end if;
  raise notice 'PASS: %', p_label;
end;
$$;

-- Runs p_sql and expects it to fail with p_sqlstate.
create or replace function test_helpers.assert_error(p_sql text, p_sqlstate text, p_label text)
returns void
language plpgsql
as $$
begin
  execute p_sql;
  raise exception 'FAIL: % (expected error %, but statement succeeded)', p_label, p_sqlstate;
exception
  when others then
    if sqlstate = p_sqlstate then
      raise notice 'PASS: %', p_label;
    else
      raise exception 'FAIL: % (expected %, got % : %)', p_label, p_sqlstate, sqlstate, sqlerrm;
    end if;
end;
$$;

grant execute on all functions in schema test_helpers to anon, authenticated;

do $test$
declare
  alice uuid := '00000000-0000-4000-8000-000000000001';
  bob   uuid := '00000000-0000-4000-8000-000000000002';
  carol uuid := '00000000-0000-4000-8000-000000000003';
  hh_alice uuid;
  hh_bob uuid;
  hh_carol uuid;
  room_kitchen uuid;
  room_carol uuid;
  asset_dishwasher uuid;
  task_dishes uuid;
  task_filter uuid;
  task_adhoc uuid;
  sched_weekly uuid;
  occ1 uuid;
  occ2 uuid;
  occ_dst uuid;
  occ_late uuid;
  occ_resched uuid;
  occ_new uuid;
  comp1 uuid;
  comp2 uuid;
  sup_tabs uuid;
  sup_vinegar uuid;
  sup_carol uuid;
  occ_guard uuid;
  occ_cancel uuid;
  comp_guard uuid;
  sched_old uuid;
  n bigint;
  v_text text;
begin
  -- Fixtures below are written directly. The workflow guards are switched on for them and off in section 15.
  perform set_config('homebuddi.workflow', 'on', false);

  -- =====================================================================
  -- 1. Registration bootstrap
  -- =====================================================================
  insert into auth.users (id, email, raw_user_meta_data) values
    (alice, 'alice@example.be', '{"display_name":"Alice","household_name":"Huis Alice"}'),
    (bob,   'bob@example.be',   '{"display_name":"Bob"}'),
    (carol, 'carol@example.be', '{"display_name":"Carol","household_name":"Huis Carol"}');

  select count(*) into n from public.profiles;
  perform test_helpers.assert_eq(n::text, '3', 'registration creates one profile per user');

  select id into hh_alice from public.households where created_by = alice;
  select id into hh_bob from public.households where created_by = bob;
  select id into hh_carol from public.households where created_by = carol;

  select name into v_text from public.households where id = hh_alice;
  perform test_helpers.assert_eq(v_text, 'Huis Alice', 'registration uses household_name metadata');

  select name into v_text from public.households where id = hh_bob;
  perform test_helpers.assert_eq(v_text, 'Mijn huis', 'registration falls back to default household name');

  select role::text into v_text from public.household_members where user_id = alice and household_id = hh_alice;
  perform test_helpers.assert_eq(v_text, 'owner', 'creator becomes owner of their household');

  select timezone into v_text from public.households where id = hh_alice;
  perform test_helpers.assert_eq(v_text, 'Europe/Brussels', 'household timezone defaults to Europe/Brussels');

  perform test_helpers.assert_error(
    format('update public.households set timezone = %L where id = %L', 'Mars/Olympus', hh_alice),
    '22023', 'invalid IANA timezone is rejected');

  -- =====================================================================
  -- 2. Membership and one-owner rule
  -- =====================================================================
  insert into public.household_members (household_id, user_id, role)
  values (hh_alice, bob, 'member');

  perform test_helpers.assert_error(
    format('insert into public.household_members (household_id, user_id, role) values (%L, %L, %L)', hh_alice, carol, 'owner'),
    '23505', 'second owner in the same household is rejected');

  -- =====================================================================
  -- 3. RLS isolation between households
  -- =====================================================================
  perform test_helpers.as_user(alice);
  select count(*) into n from public.households;
  perform test_helpers.assert_eq(n::text, '1', 'alice sees only the household she is a member of');
  -- alice is owner of hh_alice and member of nothing else; carol's household is invisible
  select count(*) into n from public.households where id = hh_carol;
  perform test_helpers.assert_eq(n::text, '0', 'alice cannot see carol household');

  perform test_helpers.as_user(carol);
  select count(*) into n from public.households;
  perform test_helpers.assert_eq(n::text, '1', 'carol sees only her own household');

  perform test_helpers.as_user(bob);
  select count(*) into n from public.profiles;
  perform test_helpers.assert_eq(n::text, '2', 'bob sees own profile and housemate alice only');

  perform test_helpers.as_user(null);
  perform test_helpers.assert_error('select count(*) from public.households', '42501',
    'anonymous role has no table privileges');

  -- =====================================================================
  -- 4. Reference data: rooms, assets, cross-household protection
  -- =====================================================================
  perform test_helpers.as_user(alice);
  insert into public.rooms (household_id, name) values (hh_alice, 'Keuken') returning id into room_kitchen;

  perform test_helpers.as_user(carol);
  insert into public.rooms (household_id, name) values (hh_carol, 'Badkamer') returning id into room_carol;
  perform test_helpers.assert_error(
    format('insert into public.rooms (household_id, name) values (%L, %L)', hh_alice, 'Inbreker'),
    '42501', 'carol cannot insert rooms into alice household');

  perform test_helpers.as_user(alice);
  perform test_helpers.assert_error(
    format('insert into public.rooms (household_id, name) values (%L, %L)', hh_alice, 'keuken'),
    '23505', 'room names are unique per household, case-insensitive');

  insert into public.assets (household_id, room_id, name, category)
  values (hh_alice, room_kitchen, 'Vaatwasser', 'keuken')
  returning id into asset_dishwasher;

  perform test_helpers.assert_error(
    format('insert into public.assets (household_id, room_id, name) values (%L, %L, %L)', hh_alice, room_carol, 'Kast'),
    '23503', 'asset cannot link to a room of another household');

  -- =====================================================================
  -- 5. Tasks: definition separate from schedule; room/asset validated
  -- =====================================================================
  insert into public.tasks (household_id, title, category, room_id, created_by)
  values (hh_alice, 'Vaatwasser uitruimen', 'routine', room_kitchen, alice)
  returning id into task_dishes;

  insert into public.tasks (household_id, title, category, asset_id, created_by)
  values (hh_alice, 'Filter vervangen', 'maintenance', asset_dishwasher, alice)
  returning id into task_filter;

  insert into public.tasks (household_id, title, category, created_by)
  values (hh_alice, 'Garage opruimen', 'cleaning', alice)
  returning id into task_adhoc;

  perform test_helpers.assert_error(
    format('insert into public.tasks (household_id, title, category, room_id) values (%L, %L, %L, %L)',
           hh_alice, 'Spook', 'cleaning', room_carol),
    '23503', 'task cannot link to a room of another household');

  -- Member can insert but not delete reference data
  perform test_helpers.as_user(bob);
  delete from public.rooms where id = room_kitchen;
  get diagnostics n = row_count;
  perform test_helpers.assert_eq(n::text, '0', 'member cannot delete rooms (RLS filters the row)');

  perform test_helpers.as_superuser();
  update public.household_members set role = 'admin' where user_id = bob and household_id = hh_alice;
  perform test_helpers.as_user(bob);
  update public.households set name = 'Huis Alice (aangepast)' where id = hh_alice;
  get diagnostics n = row_count;
  perform test_helpers.assert_eq(n::text, '1', 'admin can update the household');

  perform test_helpers.as_superuser();
  update public.households set name = 'Huis Alice' where id = hh_alice;

  -- =====================================================================
  -- 6. Schedules: validation of recurrence shapes
  -- =====================================================================
  perform test_helpers.as_user(alice);
  insert into public.task_schedules (household_id, task_id, mode, interval_count, interval_unit, weekdays, start_date)
  values (hh_alice, task_dishes, 'FIXED', 1, 'week', array[1, 3, 5]::smallint[], date '2026-12-07')
  returning id into sched_weekly;

  perform test_helpers.assert_error(
    format($q$insert into public.task_schedules (household_id, task_id, mode, interval_unit, weekdays, start_date)
              values (%L, %L, 'FIXED', 'month', array[1]::smallint[], date '2026-12-07')$q$, hh_alice, task_dishes),
    '23514', 'weekday list needs a weekly unit');

  perform test_helpers.assert_error(
    format($q$insert into public.task_schedules (household_id, task_id, mode, interval_unit, weekdays, start_date)
              values (%L, %L, 'FIXED', 'week', array[1, 1]::smallint[], date '2026-12-07')$q$, hh_alice, task_dishes),
    '23514', 'duplicate weekdays are rejected');

  perform test_helpers.assert_error(
    format($q$insert into public.task_schedules (household_id, task_id, mode, interval_unit, weekdays, start_date)
              values (%L, %L, 'FIXED', 'week', array[]::smallint[], date '2026-12-07')$q$, hh_alice, task_dishes),
    '23514', 'empty weekday list is rejected');

  perform test_helpers.assert_error(
    format($q$insert into public.task_schedules (household_id, task_id, mode, interval_unit, weekdays, start_date)
              values (%L, %L, 'FIXED', 'week', array[8]::smallint[], date '2026-12-07')$q$, hh_alice, task_dishes),
    '23514', 'weekday outside 1..7 is rejected');

  perform test_helpers.assert_error(
    format($q$insert into public.task_schedules (household_id, task_id, mode, interval_unit, weekdays, start_date)
              values (%L, %L, 'AFTER_COMPLETION', 'week', array[1]::smallint[], date '2026-12-07')$q$, hh_alice, task_dishes),
    '23514', 'after-completion schedules cannot carry calendar fields');

  perform test_helpers.assert_error(
    format($q$insert into public.task_schedules (household_id, task_id, mode, interval_unit, start_date, end_date)
              values (%L, %L, 'FIXED', 'week', date '2026-12-07', date '2026-12-01')$q$, hh_alice, task_dishes),
    '23514', 'end date before start date is rejected');

  perform test_helpers.assert_error(
    format($q$insert into public.task_schedules (household_id, task_id, mode, interval_unit, start_date)
              values (%L, %L, 'FIXED', 'week', date '2026-12-07')$q$, hh_alice, task_dishes),
    '23505', 'only one active schedule per task');

  -- =====================================================================
  -- 7. Occurrences: duplicate prevention and composite key validation
  -- =====================================================================
  insert into public.task_occurrences (household_id, task_id, schedule_id, original_due_date, due_date)
  values (hh_alice, task_dishes, sched_weekly, date '2026-12-07', date '2026-12-07')
  returning id into occ1;

  perform test_helpers.assert_error(
    format($q$insert into public.task_occurrences (household_id, task_id, original_due_date, due_date)
              values (%L, %L, date '2026-12-07', date '2026-12-07')$q$, hh_alice, task_dishes),
    '23505', 'duplicate due date for the same task is rejected');

  perform test_helpers.assert_error(
    format($q$insert into public.task_occurrences (household_id, task_id, schedule_id, original_due_date, due_date)
              values (%L, %L, %L, date '2026-12-07', date '2026-12-08')$q$, hh_alice, task_dishes, sched_weekly),
    '23505', 'schedule cannot generate the same original date twice');

  perform test_helpers.assert_error(
    format($q$insert into public.task_occurrences (household_id, task_id, schedule_id, original_due_date, due_date)
              values (%L, %L, %L, date '2026-12-09', date '2026-12-09')$q$, hh_alice, task_filter, sched_weekly),
    '23503', 'occurrence cannot reference a schedule of another task');

  -- RLS blocks this for alice (42501). The FK guard is tested as superuser so it is proven independently of RLS.
  perform test_helpers.assert_error(
    format($q$insert into public.task_occurrences (household_id, task_id, original_due_date, due_date)
              values (%L, %L, date '2026-12-07', date '2026-12-07')$q$, hh_carol, task_dishes),
    '42501', 'alice cannot create an occurrence in a household she does not belong to');
  perform test_helpers.as_superuser();
  perform test_helpers.assert_error(
    format($q$insert into public.task_occurrences (household_id, task_id, original_due_date, due_date)
              values (%L, %L, date '2026-12-21', date '2026-12-21')$q$, hh_carol, task_dishes),
    '23503', 'occurrence household must match the task household (FK guard, independent of RLS)');
  perform test_helpers.as_user(alice);

  -- =====================================================================
  -- 8. Completion: idempotent, local-date aware, status-checked
  -- =====================================================================
  select complete_occurrence(occ1, 25, 'Goed gedaan', timestamptz '2026-12-07 10:00:00+01') into comp1;
  select complete_occurrence(occ1, 25, 'Goed gedaan', timestamptz '2026-12-07 10:00:00+01') into comp2;
  perform test_helpers.assert_eq(comp2::text, comp1::text, 'completing twice returns the same completion (retry-safe)');

  select count(*) into n from public.task_completions where occurrence_id = occ1;
  perform test_helpers.assert_eq(n::text, '1', 'only one completion row exists for the occurrence');

  select status::text into v_text from public.task_occurrences where id = occ1;
  perform test_helpers.assert_eq(v_text, 'completed', 'completion marks the occurrence completed');

  select completed_by::text into v_text from public.task_completions where id = comp1;
  perform test_helpers.assert_eq(v_text, alice::text, 'completion records the completing user');

  -- DST / timezone: 23:30 UTC on 28 March 2026 is 00:30 on 29 March in Brussels (CET -> CEST switch is 29 March)
  insert into public.task_occurrences (household_id, task_id, original_due_date, due_date)
  values (hh_alice, task_adhoc, date '2026-03-29', date '2026-03-29')
  returning id into occ_dst;

  select complete_occurrence(occ_dst, null, null, timestamptz '2026-03-28 23:30:00+00') into comp2;
  select completed_on::text into v_text from public.task_completions where id = comp2;
  perform test_helpers.assert_eq(v_text, '2026-03-29', 'completed_on uses the household timezone, not UTC');

  -- Delayed completion: an occurrence due in February completed in April is accepted and recorded as April
  insert into public.task_occurrences (household_id, task_id, original_due_date, due_date)
  values (hh_alice, task_filter, date '2026-02-10', date '2026-02-10')
  returning id into occ_late;

  select complete_occurrence(occ_late, null, null, timestamptz '2026-04-02 09:00:00+02') into comp2;
  select completed_on::text into v_text from public.task_completions where id = comp2;
  perform test_helpers.assert_eq(v_text, '2026-04-02', 'late completion is recorded on the actual completion date');

  perform test_helpers.as_user(carol);
  perform test_helpers.assert_error(format('select complete_occurrence(%L)', occ1), 'P0002',
    'other household cannot complete an occurrence');

  -- =====================================================================
  -- 9. Rescheduling keeps history and is retry-safe
  -- =====================================================================
  perform test_helpers.as_user(alice);
  insert into public.task_occurrences (household_id, task_id, schedule_id, original_due_date, due_date)
  values (hh_alice, task_dishes, sched_weekly, date '2026-12-09', date '2026-12-09')
  returning id into occ_resched;

  select reschedule_occurrence(occ_resched, date '2026-12-10') into occ_new;

  select status::text into v_text from public.task_occurrences where id = occ_resched;
  perform test_helpers.assert_eq(v_text, 'rescheduled', 'original occurrence is kept with status rescheduled');

  select status::text into v_text from public.task_occurrences where id = occ_new;
  perform test_helpers.assert_eq(v_text, 'scheduled', 'replacement occurrence is scheduled');

  select original_due_date::text into v_text from public.task_occurrences where id = occ_new;
  perform test_helpers.assert_eq(v_text, '2026-12-09', 'replacement keeps the original due date');

  select rescheduled_from_id::text into v_text from public.task_occurrences where id = occ_new;
  perform test_helpers.assert_eq(v_text, occ_resched::text, 'replacement points to the row it replaced');

  select reschedule_occurrence(occ_resched, date '2026-12-10') into comp2;
  perform test_helpers.assert_eq(comp2::text, occ_new::text, 'rescheduling twice returns the same replacement (retry-safe)');

  perform test_helpers.assert_error(format('select complete_occurrence(%L)', occ_resched), '22023',
    'a rescheduled occurrence cannot be completed');

  perform test_helpers.assert_error(
    format($q$insert into public.task_occurrences (household_id, task_id, schedule_id, original_due_date, due_date)
              values (%L, %L, %L, date '2026-12-09', date '2026-12-11')$q$, hh_alice, task_dishes, sched_weekly),
    '23505', 'rescheduled occurrence is not regenerated from its original date');

  insert into public.task_occurrences (household_id, task_id, schedule_id, original_due_date, due_date)
  values (hh_alice, task_dishes, sched_weekly, date '2026-12-14', date '2026-12-14')
  returning id into occ2;

  perform test_helpers.assert_error(format('select reschedule_occurrence(%L, date %L)', occ_new, '2026-12-14'), '23505',
    'rescheduling onto an occupied date is rejected');

  -- =====================================================================
  -- 10. Completion history is protected from deletion
  -- =====================================================================
  perform test_helpers.as_superuser();
  perform test_helpers.assert_error(format('delete from public.task_occurrences where id = %L', occ1), '23503',
    'completed occurrence cannot be deleted');
  perform test_helpers.assert_error(format('delete from public.tasks where id = %L', task_dishes), '23503',
    'task with history cannot be hard-deleted');

  -- =====================================================================
  -- 11. Supplies: many per task, household-validated
  -- =====================================================================
  perform test_helpers.as_user(alice);
  insert into public.supplies (household_id, name, unit) values (hh_alice, 'Vaatwastabletten', 'stuk')
  returning id into sup_tabs;
  insert into public.supplies (household_id, name, unit) values (hh_alice, 'Witte azijn', 'ml')
  returning id into sup_vinegar;

  insert into public.task_supplies (household_id, task_id, supply_id, quantity_note)
  values (hh_alice, task_dishes, sup_tabs, '1 tablet'),
         (hh_alice, task_dishes, sup_vinegar, '50 ml');

  select count(*) into n from public.task_supplies where task_id = task_dishes;
  perform test_helpers.assert_eq(n::text, '2', 'a task can have multiple supplies');

  perform test_helpers.as_user(carol);
  insert into public.supplies (household_id, name) values (hh_carol, 'Ontkalker') returning id into sup_carol;
  perform test_helpers.as_user(alice);
  perform test_helpers.assert_error(
    format('insert into public.task_supplies (household_id, task_id, supply_id) values (%L, %L, %L)',
           hh_alice, task_dishes, sup_carol),
    '23503', 'task cannot use a supply from another household');

  -- =====================================================================
  -- 12. Deleting a room clears the link but keeps the task
  -- =====================================================================
  perform test_helpers.as_superuser();
  update public.household_members set role = 'admin' where user_id = bob and household_id = hh_alice;
  perform test_helpers.as_user(bob);
  delete from public.rooms where id = room_kitchen;

  perform test_helpers.as_superuser();
  select room_id::text into v_text from public.tasks where id = task_dishes;
  perform test_helpers.assert_eq(coalesce(v_text, 'NULL'), 'NULL', 'deleting a room unlinks its tasks without deleting them');

  -- =====================================================================
  -- 13. Notifications: per-user visibility and server-side creation
  -- =====================================================================
  insert into public.notifications (household_id, user_id, occurrence_id, type, title, scheduled_for)
  values (hh_alice, alice, occ2, 'occurrence_due', 'Vaatwasser uitruimen', now());

  perform test_helpers.assert_error(
    format($q$insert into public.notifications (household_id, user_id, type, title, scheduled_for)
              values (%L, %L, 'weekly_summary', 'Vreemd', now())$q$, hh_alice, carol),
    '23503', 'notification cannot target a non-member');

  perform test_helpers.assert_error(
    format($q$insert into public.notifications (household_id, user_id, occurrence_id, type, title, scheduled_for)
              values (%L, %L, %L, 'occurrence_due', 'Dubbel', now())$q$, hh_alice, alice, occ2),
    '23505', 'one notification per type per occurrence per user');

  perform test_helpers.as_user(alice);
  select count(*) into n from public.notifications;
  perform test_helpers.assert_eq(n::text, '1', 'alice sees her notification');

  perform test_helpers.as_user(bob);
  select count(*) into n from public.notifications;
  perform test_helpers.assert_eq(n::text, '0', 'bob does not see alice notification');

  perform test_helpers.as_user(alice);
  update public.notifications set read_at = now() where user_id = alice;
  get diagnostics n = row_count;
  perform test_helpers.assert_eq(n::text, '1', 'alice can mark her notification read');

  perform test_helpers.assert_error(
    format($q$insert into public.notifications (household_id, user_id, type, title, scheduled_for)
              values (%L, %L, 'weekly_summary', 'Zelf', now())$q$, hh_alice, alice),
    '42501', 'clients cannot create notifications');

  insert into public.notification_preferences (household_id, user_id, email_enabled)
  values (hh_alice, alice, true);
  select count(*) into n from public.notification_preferences;
  perform test_helpers.assert_eq(n::text, '1', 'alice manages her own preferences');

  perform test_helpers.as_user(bob);
  select count(*) into n from public.notification_preferences;
  perform test_helpers.assert_eq(n::text, '0', 'bob cannot read alice preferences');

  -- =====================================================================
  -- 15. Occurrences, completions and schedules change only through the workflow functions
  -- =====================================================================
  perform test_helpers.as_superuser();
  perform set_config('homebuddi.workflow', 'on', false);
  insert into public.task_occurrences (household_id, task_id, schedule_id, original_due_date, due_date)
  values (hh_alice, task_dishes, sched_weekly, date '2027-01-06', date '2027-01-06')
  returning id into occ_guard;
  insert into public.task_occurrences (household_id, task_id, schedule_id, original_due_date, due_date)
  values (hh_alice, task_dishes, sched_weekly, date '2027-01-13', date '2027-01-13')
  returning id into occ_cancel;
  insert into public.task_schedules (household_id, task_id, mode, interval_count, interval_unit, start_date, ended_at)
  values (hh_alice, task_dishes, 'FIXED', 1, 'week', date '2026-06-01', now())
  returning id into sched_old;

  -- From here on the guards apply to every role. Only the workflow functions set the flag.
  perform set_config('homebuddi.workflow', '', false);
  perform test_helpers.as_user(alice);

  perform test_helpers.assert_error(
    format('update public.task_occurrences set status = %L where id = %L', 'completed', occ_guard),
    '42501', 'member cannot mark an occurrence completed without a completion record');

  perform test_helpers.assert_error(
    format('update public.task_occurrences set due_date = %L where id = %L', date '2027-01-20', occ_guard),
    '42501', 'member cannot move an occurrence directly');

  perform test_helpers.assert_error(
    format($q$insert into public.task_occurrences (household_id, task_id, schedule_id, original_due_date, due_date, status)
              values (%L, %L, %L, %L, %L, 'completed')$q$, hh_alice, task_dishes, sched_weekly, date '2027-02-03', date '2027-02-03'),
    '42501', 'member cannot insert an occurrence that is already completed');

  perform test_helpers.assert_error(
    format($q$insert into public.task_completions (household_id, task_id, occurrence_id, completed_by, completed_at, completed_on)
              values (%L, %L, %L, %L, now(), date '2026-01-01')$q$, hh_alice, task_dishes, occ_guard, alice),
    '42501', 'member cannot insert a completion with a chosen date');

  perform test_helpers.assert_error(
    format('update public.task_schedules set start_date = %L where id = %L', date '2020-01-01', sched_old),
    '42501', 'member cannot change a replaced schedule (history)');

  perform test_helpers.assert_error(
    format($q$insert into public.task_schedules (household_id, task_id, mode, interval_count, interval_unit, start_date)
              values (%L, %L, 'FIXED', 1, 'day', date '2027-01-01')$q$, hh_alice, task_dishes),
    '42501', 'member cannot create a schedule without replace_task_schedule');

  -- Cancelling goes through the workflow function, which also rejects a second cancel.
  perform cancel_occurrence(occ_cancel);

  select status::text into v_text from public.task_occurrences where id = occ_cancel;
  perform test_helpers.assert_eq(v_text, 'cancelled', 'cancel_occurrence cancels a scheduled occurrence');

  perform test_helpers.assert_error(format('select cancel_occurrence(%L)', occ_cancel), '22023',
    'a cancelled occurrence cannot be cancelled again');

  -- The workflow function still completes an occurrence, and the guard lets it through.
  select complete_occurrence(occ_guard) into comp_guard;
  select status::text into v_text from public.task_occurrences where id = occ_guard;
  perform test_helpers.assert_eq(v_text, 'completed', 'complete_occurrence still completes through the workflow');

  perform test_helpers.as_superuser();

  -- =====================================================================
  -- 15b. Function privileges: clients call only the workflow functions and the RLS helpers
  -- =====================================================================
  perform test_helpers.as_superuser();
  select count(*) into n
  from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
  where ns.nspname = 'public'
    and (has_function_privilege('anon', p.oid, 'EXECUTE') or has_function_privilege('authenticated', p.oid, 'EXECUTE'))
    and p.proname not in ('create_household', 'complete_occurrence', 'reschedule_occurrence', 'cancel_occurrence',
      'replace_task_schedule', 'has_household_role', 'is_household_member', 'shares_household_with',
      'is_valid_timezone', 'is_valid_weekday_set');
  perform test_helpers.assert_eq(n::text, '0', 'clients cannot execute trigger or internal functions');

  select count(*) into n
  from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
  where ns.nspname = 'public' and p.proname = 'replace_task_schedule'
    and has_function_privilege('anon', p.oid, 'EXECUTE');
  perform test_helpers.assert_eq(n::text, '0', 'anonymous role cannot replace a schedule');

  -- =====================================================================
  -- 14. Every public table has RLS enabled
  -- =====================================================================
  perform test_helpers.as_superuser();
  select count(*) into n
  from pg_class c
  join pg_namespace ns on ns.oid = c.relnamespace
  where ns.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;
  perform test_helpers.assert_eq(n::text, '0', 'row level security is enabled on every public table');

  raise notice '=== ALL DATABASE TESTS PASSED ===';
end;
$test$;
