-- Development seed: an example Belgian household ("Gezin Peeters").
--
-- DEV ONLY. Never run this against a production project.
-- Safe to re-run: every insert is idempotent (fixed ids and ON CONFLICT DO NOTHING).
--
-- The household belongs to the account with e-mail gezin.peeters@example.be.
--  - If that account already exists (for example created through the app), the seed attaches data to its household.
--  - If it does not exist, the seed creates a minimal auth user for local development.
--
-- Times and dates are fixed on purpose: the seed is a reproducible example, not a live feed.

-- The schedule rows below are written directly. Allow the workflow guards for this session (dev seed only).
select set_config('homebuddi.workflow', 'on', false);

do $seed$
declare
  c_email constant text := 'gezin.peeters@example.be';
  v_user uuid;
  v_hh uuid;
begin
  select u.id into v_user from auth.users u where u.email = c_email;

  if v_user is null then
    v_user := '00000000-0000-4000-8000-00000000d001';
    insert into auth.users (id, email, raw_user_meta_data)
    values (
      v_user,
      c_email,
      '{"display_name":"Lotte Peeters","household_name":"Gezin Peeters"}'::jsonb
    );
  end if;

  -- The registration trigger creates the household. Look it up; do not create a second one.
  select h.id into v_hh from public.households h where h.created_by = v_user order by h.created_at limit 1;
  if v_hh is null then
    raise exception 'Seed: account % has no household. Sign in once through the app, then re-run the seed.', c_email;
  end if;

  -- Rooms
  insert into public.rooms (household_id, name, floor_label, sort_order) values
    (v_hh, 'Keuken',     'Gelijkvloers',  1),
    (v_hh, 'Woonkamer',  'Gelijkvloers',  2),
    (v_hh, 'Toilet',     'Gelijkvloers',  3),
    (v_hh, 'Gang',       'Gelijkvloers',  4),
    (v_hh, 'Badkamer',   'Verdieping 1',  5),
    (v_hh, 'Slaapkamer', 'Verdieping 1',  6),
    (v_hh, 'Berging',    'Kelder',        7),
    (v_hh, 'Tuin',       'Buiten',        8)
  on conflict do nothing;

  -- Assets (appliances and installations)
  insert into public.assets (id, household_id, room_id, name, category, purchase_date, warranty_until) values
    ('a0000000-0000-4000-8000-000000000001', v_hh, (select id from public.rooms where household_id = v_hh and name = 'Keuken'),   'Vaatwasser',  'huishoudtoestel', null, null),
    ('a0000000-0000-4000-8000-000000000002', v_hh, (select id from public.rooms where household_id = v_hh and name = 'Keuken'),   'Afzuigkap',   'huishoudtoestel', null, null),
    ('a0000000-0000-4000-8000-000000000003', v_hh, (select id from public.rooms where household_id = v_hh and name = 'Berging'),  'Wasmachine',  'huishoudtoestel', null, null),
    ('a0000000-0000-4000-8000-000000000004', v_hh, (select id from public.rooms where household_id = v_hh and name = 'Berging'),  'Droogkast',   'huishoudtoestel', null, null),
    ('a0000000-0000-4000-8000-000000000005', v_hh, (select id from public.rooms where household_id = v_hh and name = 'Berging'),  'Gasketel',    'verwarming',      '2019-10-01', '2029-10-01')
  on conflict do nothing;

  -- Supplies
  insert into public.supplies (id, household_id, name, unit) values
    ('b0000000-0000-4000-8000-000000000001', v_hh, 'Vaatwastabletten', 'stuk'),
    ('b0000000-0000-4000-8000-000000000002', v_hh, 'Witte azijn',      'ml'),
    ('b0000000-0000-4000-8000-000000000003', v_hh, 'Bicarbonaat',      'g'),
    ('b0000000-0000-4000-8000-000000000004', v_hh, 'Ontkalker',        'ml'),
    ('b0000000-0000-4000-8000-000000000005', v_hh, 'Allesreiniger',    'ml'),
    ('b0000000-0000-4000-8000-000000000006', v_hh, 'Glasreiniger',     'ml'),
    ('b0000000-0000-4000-8000-000000000007', v_hh, 'Wasmiddel',        'ml'),
    ('b0000000-0000-4000-8000-000000000008', v_hh, 'Microvezeldoek',   'stuk')
  on conflict do nothing;

  -- Tasks, each with one active schedule.
  -- Schedule ids follow the task numbers: d0000000-...-0000000000NN belongs to c0000000-...-0000000000NN.
  insert into public.tasks (id, household_id, title, description, category, room_id, asset_id, estimated_minutes, created_by) values
    ('c0000000-0000-4000-8000-000000000001', v_hh, 'Stofzuigen woonkamer',      null, 'cleaning',    (select id from public.rooms where household_id = v_hh and name = 'Woonkamer'),  null,                                       20, v_user),
    ('c0000000-0000-4000-8000-000000000002', v_hh, 'Keuken schoonmaken',        null, 'cleaning',    (select id from public.rooms where household_id = v_hh and name = 'Keuken'),     null,                                       30, v_user),
    ('c0000000-0000-4000-8000-000000000003', v_hh, 'Badkamer schoonmaken',      null, 'cleaning',    (select id from public.rooms where household_id = v_hh and name = 'Badkamer'),   null,                                       40, v_user),
    ('c0000000-0000-4000-8000-000000000004', v_hh, 'Toilet schoonmaken',        null, 'cleaning',    (select id from public.rooms where household_id = v_hh and name = 'Toilet'),     null,                                       10, v_user),
    ('c0000000-0000-4000-8000-000000000005', v_hh, 'Vloer dweilen keuken',      null, 'cleaning',    (select id from public.rooms where household_id = v_hh and name = 'Keuken'),     null,                                       25, v_user),
    ('c0000000-0000-4000-8000-000000000006', v_hh, 'Ramen lappen',              null, 'cleaning',    (select id from public.rooms where household_id = v_hh and name = 'Woonkamer'),  null,                                       60, v_user),
    ('c0000000-0000-4000-8000-000000000007', v_hh, 'Afval buitenzetten',        'Dagen en ophaling volgen het ophaalschema van je gemeente.', 'routine', null, null, 5, v_user),
    ('c0000000-0000-4000-8000-000000000008', v_hh, 'Bedlinnen wassen',          null, 'routine',     (select id from public.rooms where household_id = v_hh and name = 'Slaapkamer'), null,                                       15, v_user),
    ('c0000000-0000-4000-8000-000000000009', v_hh, 'Tuin: gras maaien',         null, 'maintenance', (select id from public.rooms where household_id = v_hh and name = 'Tuin'),      null,                                       45, v_user),
    ('c0000000-0000-4000-8000-000000000010', v_hh, 'Vaatwasser filter reinigen', null, 'maintenance', null, 'a0000000-0000-4000-8000-000000000001',                                                                    10, v_user),
    ('c0000000-0000-4000-8000-000000000011', v_hh, 'Afzuigkap filter reinigen', null, 'maintenance', null, 'a0000000-0000-4000-8000-000000000002',                                                                    15, v_user),
    ('c0000000-0000-4000-8000-000000000012', v_hh, 'Wasmachine trommel ontkalken', null, 'maintenance', null, 'a0000000-0000-4000-8000-000000000003',                                                                  15, v_user),
    ('c0000000-0000-4000-8000-000000000013', v_hh, 'Droogkast filter ontpluizen', null, 'maintenance', null, 'a0000000-0000-4000-8000-000000000004',                                                                  10, v_user),
    ('c0000000-0000-4000-8000-000000000014', v_hh, 'Gasketel jaarlijkse onderhoudsbeurt', 'Laat de onderhoudsbeurt uitvoeren door een erkende installateur.', 'maintenance', null, 'a0000000-0000-4000-8000-000000000005', 60, v_user),
    ('c0000000-0000-4000-8000-000000000015', v_hh, 'Rookmelders testen',        null, 'maintenance', (select id from public.rooms where household_id = v_hh and name = 'Gang'),        null,                                       5, v_user)
  on conflict do nothing;

  insert into public.task_schedules (id, household_id, task_id, mode, interval_count, interval_unit, weekdays, day_of_month, start_date) values
    ('d0000000-0000-4000-8000-000000000001', v_hh, 'c0000000-0000-4000-8000-000000000001', 'FIXED', 1, 'week',  array[1,4]::smallint[], null, '2026-12-07'),
    ('d0000000-0000-4000-8000-000000000002', v_hh, 'c0000000-0000-4000-8000-000000000002', 'FIXED', 1, 'week',  array[6]::smallint[],   null, '2026-12-05'),
    ('d0000000-0000-4000-8000-000000000003', v_hh, 'c0000000-0000-4000-8000-000000000003', 'FIXED', 2, 'week',  array[6]::smallint[],   null, '2026-12-05'),
    ('d0000000-0000-4000-8000-000000000004', v_hh, 'c0000000-0000-4000-8000-000000000004', 'FIXED', 1, 'week',  array[3]::smallint[],   null, '2026-12-09'),
    ('d0000000-0000-4000-8000-000000000005', v_hh, 'c0000000-0000-4000-8000-000000000005', 'FIXED', 1, 'month', null,                   1,    '2026-12-01'),
    ('d0000000-0000-4000-8000-000000000006', v_hh, 'c0000000-0000-4000-8000-000000000006', 'FIXED', 6, 'month', null,                   null, '2026-04-15'),
    ('d0000000-0000-4000-8000-000000000007', v_hh, 'c0000000-0000-4000-8000-000000000007', 'FIXED', 1, 'week',  array[2]::smallint[],   null, '2026-12-08'),
    ('d0000000-0000-4000-8000-000000000008', v_hh, 'c0000000-0000-4000-8000-000000000008', 'FIXED', 2, 'week',  array[7]::smallint[],   null, '2026-12-06'),
    ('d0000000-0000-4000-8000-000000000009', v_hh, 'c0000000-0000-4000-8000-000000000009', 'FIXED', 1, 'week',  array[6]::smallint[],   null, '2027-03-06'),
    ('d0000000-0000-4000-8000-000000000010', v_hh, 'c0000000-0000-4000-8000-000000000010', 'AFTER_COMPLETION', 3, 'month', null, null, '2026-11-15'),
    ('d0000000-0000-4000-8000-000000000011', v_hh, 'c0000000-0000-4000-8000-000000000011', 'AFTER_COMPLETION', 3, 'month', null, null, '2026-12-10'),
    ('d0000000-0000-4000-8000-000000000012', v_hh, 'c0000000-0000-4000-8000-000000000012', 'FIXED', 3, 'month', null,                   null, '2027-01-15'),
    ('d0000000-0000-4000-8000-000000000013', v_hh, 'c0000000-0000-4000-8000-000000000013', 'FIXED', 1, 'month', null,                   1,    '2027-01-01'),
    ('d0000000-0000-4000-8000-000000000014', v_hh, 'c0000000-0000-4000-8000-000000000014', 'FIXED', 1, 'year',  null,                   null, '2027-10-15'),
    ('d0000000-0000-4000-8000-000000000015', v_hh, 'c0000000-0000-4000-8000-000000000015', 'FIXED', 6, 'month', null,                   null, '2027-01-15')
  on conflict do nothing;

  -- Supplies per task
  insert into public.task_supplies (household_id, task_id, supply_id, quantity_note) values
    (v_hh, 'c0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000005', '30 ml'),
    (v_hh, 'c0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000008', '1 stuk'),
    (v_hh, 'c0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000004', '50 ml'),
    (v_hh, 'c0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000005', '30 ml'),
    (v_hh, 'c0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000008', '1 stuk'),
    (v_hh, 'c0000000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000005', '50 ml'),
    (v_hh, 'c0000000-0000-4000-8000-000000000006', 'b0000000-0000-4000-8000-000000000006', '100 ml'),
    (v_hh, 'c0000000-0000-4000-8000-000000000006', 'b0000000-0000-4000-8000-000000000008', '1 stuk'),
    (v_hh, 'c0000000-0000-4000-8000-000000000008', 'b0000000-0000-4000-8000-000000000007', '1 dop'),
    (v_hh, 'c0000000-0000-4000-8000-000000000010', 'b0000000-0000-4000-8000-000000000002', '250 ml'),
    (v_hh, 'c0000000-0000-4000-8000-000000000011', 'b0000000-0000-4000-8000-000000000005', '30 ml')
  on conflict do nothing;
end
$seed$;
