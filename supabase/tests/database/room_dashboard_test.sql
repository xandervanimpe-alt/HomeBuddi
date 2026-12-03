-- Database tests for migration 0011: room dashboard, routine steps, step ticks and room supply items.
-- Runs after schema_and_rls_test.sql, which creates the test_helpers schema.

do $test$
declare
  dana uuid := '00000000-0000-4000-8000-000000000101';
  eva  uuid := '00000000-0000-4000-8000-000000000102';
  hh_dana uuid;
  hh_eva uuid;
  room_dana uuid;
  task_dana uuid;
  step_dana uuid;
  n bigint;
begin
  perform set_config('homebuddi.workflow', 'on', false);

  insert into auth.users (id, email, raw_user_meta_data) values
    (dana, 'dana@example.be', '{"display_name":"Dana","household_name":"Huis Dana"}'),
    (eva,  'eva@example.be',  '{"display_name":"Eva","household_name":"Huis Eva"}');

  select id into hh_dana from public.households where name = 'Huis Dana';
  select id into hh_eva from public.households where name = 'Huis Eva';

  insert into public.rooms (household_id, name) values (hh_dana, 'Badkamer') returning id into room_dana;
  perform test_helpers.assert_eq(
    (select icon from public.rooms where id = room_dana), 'home', 'new rooms get the default icon');

  insert into public.tasks (household_id, title, category, room_id, routine_type, created_by)
    values (hh_dana, 'Dagelijkse badkamer', 'cleaning', room_dana, 'daily', dana)
    returning id into task_dana;

  insert into public.routine_steps (household_id, task_id, position, title)
    values (hh_dana, task_dana, 0, 'Wastafel kort reinigen')
    returning id into step_dana;

  -- Members manage their own household's steps; other households are invisible and locked out.
  perform test_helpers.as_user(dana);
  perform test_helpers.assert_error(
    format('insert into public.routine_steps (household_id, task_id, position, title) values (%L, %L, 1, %L)',
           hh_eva, task_dana, 'Inbreken'),
    '42501', 'member cannot add a step to another household');

  perform test_helpers.assert_error(
    format('insert into public.step_completions (household_id, step_id, completed_on) values (%L, %L, date %L)',
           hh_eva, step_dana, '2026-12-03'),
    '42501', 'member cannot tick a step in another household');
  perform test_helpers.as_superuser();

  -- Ticks: one per step per day. The second tick on the same day is refused.
  perform test_helpers.as_user(dana);
  insert into public.step_completions (household_id, step_id, completed_on, completed_by)
    values (hh_dana, step_dana, date '2026-12-03', dana);
  perform test_helpers.assert_error(
    format('insert into public.step_completions (household_id, step_id, completed_on) values (%L, %L, date %L)',
           hh_dana, step_dana, '2026-12-03'),
    '23505', 'one tick per step per day');

  -- A tick is history: clients have no DELETE privilege on it, and the tick stays.
  perform test_helpers.assert_error(
    format('delete from public.step_completions where step_id = %L', step_dana),
    '42501', 'a tick cannot be deleted by a client');
  perform test_helpers.as_superuser();
  select count(*) into n from public.step_completions where step_id = step_dana;
  perform test_helpers.assert_eq(n::text, '1', 'the tick is still there after the refused delete');

  -- Unticking keeps the row. The member may set unticked_at, nothing else; a re-tick the same day is allowed.
  perform test_helpers.as_user(dana);
  update public.step_completions set unticked_at = now() where step_id = step_dana;
  perform test_helpers.assert_error(
    format('update public.step_completions set completed_on = date %L where step_id = %L', '2026-12-04', step_dana),
    '42501', 'a tick day cannot be changed');
  insert into public.step_completions (household_id, step_id, completed_on) values (hh_dana, step_dana, date '2026-12-03');
  perform test_helpers.as_superuser();
  select count(*) into n from public.step_completions where step_id = step_dana;
  perform test_helpers.assert_eq(n::text, '2', 'an unticked row is kept and a new tick is added');

  -- Supply items are private to their household.
  perform test_helpers.as_user(dana);
  insert into public.room_supply_items (household_id, room_id, name) values (hh_dana, room_dana, 'Badkamerreiniger');
  perform test_helpers.as_user(eva);
  select count(*) into n from public.room_supply_items;
  perform test_helpers.assert_eq(n::text, '0', 'supply items of another household are invisible');
  perform test_helpers.as_superuser();

  -- Archiving a room keeps its tasks and history linked.
  perform test_helpers.as_user(dana);
  update public.rooms set archived_at = now() where id = room_dana;
  perform test_helpers.as_superuser();
  select count(*) into n from public.tasks where room_id = room_dana;
  perform test_helpers.assert_eq(n::text, '1', 'archiving a room keeps its tasks linked');

  raise notice '=== ROOM DASHBOARD TESTS PASSED ===';
end;
$test$;
