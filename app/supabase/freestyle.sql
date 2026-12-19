-- AakiBookie: freestyle drawings (saved so they can be reopened and replayed as a time-lapse).
-- Run ONCE in Supabase > SQL Editor > New query. Needs classes.sql to have been run first
-- (it uses the owns_child() and teaches_child() helpers from there). Safe to re-run.

create table if not exists public.artworks (
  id          uuid primary key default gen_random_uuid(),
  child_id    uuid not null references public.children(id) on delete cascade,
  title       text not null default 'My drawing' check (char_length(title) between 1 and 60),
  doc         jsonb not null check (pg_column_size(doc) < 4000000),   -- { v, size, ops:[...] } every action, in order
  thumb       text,                                                    -- tiny JPEG picture for the gallery
  duration_ms int,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists artworks_child_idx on public.artworks (child_id, updated_at desc);

alter table public.artworks enable row level security;

-- A parent can do everything with their own child's drawings.
drop policy if exists "parent owns artworks" on public.artworks;
create policy "parent owns artworks" on public.artworks
  for all to authenticated using (public.owns_child(child_id)) with check (public.owns_child(child_id));

-- A teacher can READ (never edit) drawings of children in their classes.
drop policy if exists "teacher reads roster artworks" on public.artworks;
create policy "teacher reads roster artworks" on public.artworks
  for select to authenticated using (public.teaches_child(child_id));
