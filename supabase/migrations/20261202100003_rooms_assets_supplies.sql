-- 0003: household reference data: rooms, assets, supplies

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  floor_label text check (floor_label is null or char_length(floor_label) <= 30),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rooms_id_household_key unique (id, household_id)
);

create unique index rooms_household_name_key on public.rooms (household_id, lower(btrim(name)));

create trigger rooms_set_updated_at
  before update on public.rooms
  for each row execute function public.set_updated_at();

create table public.assets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  room_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  category text check (category is null or char_length(category) <= 60),
  brand text check (brand is null or char_length(brand) <= 80),
  model text check (model is null or char_length(model) <= 80),
  serial_number text check (serial_number is null or char_length(serial_number) <= 80),
  purchase_date date,
  warranty_until date,
  notes text check (notes is null or char_length(notes) <= 5000),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint assets_id_household_key unique (id, household_id),
  -- Room must belong to the same household. Deleting the room only clears the link.
  constraint assets_room_fk foreign key (room_id, household_id)
    references public.rooms (id, household_id) on delete set null (room_id),
  constraint assets_warranty_after_purchase
    check (warranty_until is null or purchase_date is null or warranty_until >= purchase_date)
);

create index assets_household_id_idx on public.assets (household_id);
create index assets_room_id_idx on public.assets (room_id);

create trigger assets_set_updated_at
  before update on public.assets
  for each row execute function public.set_updated_at();

create table public.supplies (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  unit text check (unit is null or char_length(unit) <= 30),
  notes text check (notes is null or char_length(notes) <= 2000),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint supplies_id_household_key unique (id, household_id)
);

create unique index supplies_household_name_key on public.supplies (household_id, lower(btrim(name)));

create trigger supplies_set_updated_at
  before update on public.supplies
  for each row execute function public.set_updated_at();
