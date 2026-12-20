-- AakiBookie paid course ("Picture Adventures"): who may use it, and the children's pictures.
-- Run ONCE in Supabase > SQL Editor > New query. Needs classes.sql to have been run first (uses owns_child()).
-- Safe to re-run.
--
-- PRIVACY: course pictures include the child's answers (for example who they chose to draw). They are visible to
-- the parent ONLY. There is deliberately NO teacher policy on course_artworks. No voice recordings are stored.

create table if not exists public.course_access (
  user_id    uuid not null references auth.users(id) on delete cascade,
  course_id  text not null,
  expires_at timestamptz,                         -- null = never expires
  source     text,                                -- e.g. 'bkash', 'school-bundle', 'gift'
  created_at timestamptz not null default now(),
  primary key (user_id, course_id)
);
alter table public.course_access enable row level security;
drop policy if exists "read own course access" on public.course_access;
create policy "read own course access" on public.course_access
  for select to authenticated using (user_id = auth.uid());
-- No insert/update policy on purpose: access is granted by you (or by a payment webhook), never by the app.

-- Adventures anyone may try without buying.
create table if not exists public.course_free_preview (
  course_id   text not null,
  scenario_id text not null,
  primary key (course_id, scenario_id)
);
alter table public.course_free_preview enable row level security;
drop policy if exists "read free preview" on public.course_free_preview;
create policy "read free preview" on public.course_free_preview for select to authenticated using (true);
insert into public.course_free_preview (course_id, scenario_id) values ('picture-adventures', 'village') on conflict do nothing;

create or replace function public.has_course_access(p_course text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.course_access
                 where user_id = auth.uid() and course_id = p_course and (expires_at is null or expires_at > now()));
$$;
revoke execute on function public.has_course_access(text) from public, anon;
grant  execute on function public.has_course_access(text) to authenticated;

create table if not exists public.course_artworks (
  id           uuid primary key default gen_random_uuid(),
  child_id     uuid not null references public.children(id) on delete cascade,
  course_id    text not null,
  scenario_id  text not null,
  title        text not null default 'My picture' check (char_length(title) between 1 and 80),
  status       text not null default 'in_progress' check (status in ('in_progress','completed')),
  doc          jsonb not null check (pg_column_size(doc) < 4000000),     -- every action, in order (for save + time-lapse)
  meta         jsonb not null default '{}'::jsonb,                        -- the child's answers to the tutor's questions
  thumb        text,
  duration_ms  int,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists course_artworks_idx on public.course_artworks (child_id, course_id, scenario_id, updated_at desc);
alter table public.course_artworks enable row level security;

-- Parent can read/delete their child's pictures any time; saving a picture needs access to that adventure
-- (a free-preview adventure, or a paid course_access row).
drop policy if exists "parent reads course art" on public.course_artworks;
create policy "parent reads course art" on public.course_artworks
  for select to authenticated using (public.owns_child(child_id));
drop policy if exists "parent deletes course art" on public.course_artworks;
create policy "parent deletes course art" on public.course_artworks
  for delete to authenticated using (public.owns_child(child_id));
drop policy if exists "parent saves course art" on public.course_artworks;
create policy "parent saves course art" on public.course_artworks
  for insert to authenticated with check (
    public.owns_child(child_id) and (
      exists (select 1 from public.course_free_preview p where p.course_id = course_artworks.course_id and p.scenario_id = course_artworks.scenario_id)
      or public.has_course_access(course_id)));
drop policy if exists "parent updates course art" on public.course_artworks;
create policy "parent updates course art" on public.course_artworks
  for update to authenticated
  using (public.owns_child(child_id))
  with check (
    public.owns_child(child_id) and (
      exists (select 1 from public.course_free_preview p where p.course_id = course_artworks.course_id and p.scenario_id = course_artworks.scenario_id)
      or public.has_course_access(course_id)));

-- To unlock a family after they pay (run as you, in the SQL editor):
--   insert into public.course_access (user_id, course_id, expires_at, source)
--   select id, 'picture-adventures', now() + interval '1 year', 'manual' from auth.users where email = 'parent@example.com'
--   on conflict (user_id, course_id) do update set expires_at = excluded.expires_at;
