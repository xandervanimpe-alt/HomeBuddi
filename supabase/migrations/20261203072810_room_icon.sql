-- 0011: optional icon for rooms. Stores a short icon key (for example 'kitchen'), not an image.
-- Additive and nullable: existing rows and policies are unaffected.

alter table public.rooms
  add column icon text
  check (icon is null or icon ~ '^[a-z][a-z0-9-]{0,39}$');
