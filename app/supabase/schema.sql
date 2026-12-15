-- AakiBookie backend schema. Paste into Supabase > SQL Editor > New query > Run.
-- Safe to run once on a fresh project.

-- 1. Tables ---------------------------------------------------------------
create table public.children (
  id          uuid primary key default gen_random_uuid(),
  parent_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nickname    text not null check (char_length(nickname) between 1 and 30),
  avatar      text not null default 'star',
  settings    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create table public.progress (
  id            uuid primary key default gen_random_uuid(),
  child_id      uuid not null references public.children(id) on delete cascade,
  level_id      text not null,
  status        text not null default 'started' check (status in ('started','completed')),
  attempts      int  not null default 0,
  best_accuracy numeric,
  completed_at  timestamptz,
  updated_at    timestamptz not null default now(),
  unique (child_id, level_id)
);

-- One row per finished or abandoned attempt: points + timestamps for the time-lapse.
create table public.drawings (
  id          uuid primary key default gen_random_uuid(),
  child_id    uuid not null references public.children(id) on delete cascade,
  level_id    text not null,
  strokes     jsonb not null,           -- [[ [x,y,t], ... ], ...] x,y in 0..1, t in ms
  duration_ms int,
  created_at  timestamptz not null default now()
);

create table public.consents (
  id            uuid primary key default gen_random_uuid(),
  parent_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  terms_version text not null,
  mic_consent   boolean not null default false,
  accepted_at   timestamptz not null default now()
);

-- Used only by the speech Edge Function (rate limiting). No client access.
create table public.stt_usage (
  id         bigint generated always as identity primary key,
  user_id    uuid not null,
  created_at timestamptz not null default now()
);
create index on public.stt_usage (user_id, created_at desc);

-- 2. Row Level Security: a parent can only touch their own children's rows ---
alter table public.children  enable row level security;
alter table public.progress  enable row level security;
alter table public.drawings  enable row level security;
alter table public.consents  enable row level security;
alter table public.stt_usage enable row level security;   -- no policies = no client access

create policy "parent owns child" on public.children
  for all to authenticated
  using (parent_id = auth.uid()) with check (parent_id = auth.uid());

create policy "parent owns progress" on public.progress
  for all to authenticated
  using (exists (select 1 from public.children c where c.id = child_id and c.parent_id = auth.uid()))
  with check (exists (select 1 from public.children c where c.id = child_id and c.parent_id = auth.uid()));

create policy "parent owns drawings" on public.drawings
  for all to authenticated
  using (exists (select 1 from public.children c where c.id = child_id and c.parent_id = auth.uid()))
  with check (exists (select 1 from public.children c where c.id = child_id and c.parent_id = auth.uid()));

create policy "parent owns consents" on public.consents
  for all to authenticated
  using (parent_id = auth.uid()) with check (parent_id = auth.uid());

-- 3. One call that saves progress + the drawing atomically -----------------
-- security invoker = RLS still applies, so a parent can't write to someone else's child.
create or replace function public.record_level_result(
  p_child uuid, p_level text, p_accuracy numeric, p_completed boolean,
  p_strokes jsonb default null, p_duration_ms int default null
) returns void
language plpgsql security invoker set search_path = public as $$
begin
  insert into public.progress (child_id, level_id, status, attempts, best_accuracy, completed_at)
  values (p_child, p_level, case when p_completed then 'completed' else 'started' end, 1,
          p_accuracy, case when p_completed then now() end)
  on conflict (child_id, level_id) do update set
    attempts      = progress.attempts + 1,
    best_accuracy = greatest(coalesce(progress.best_accuracy, 0), coalesce(excluded.best_accuracy, 0)),
    status        = case when progress.status = 'completed' or excluded.status = 'completed'
                         then 'completed' else 'started' end,
    completed_at  = coalesce(progress.completed_at, excluded.completed_at),
    updated_at    = now();

  if p_strokes is not null and jsonb_typeof(p_strokes) = 'array' and jsonb_array_length(p_strokes) > 0 then
    insert into public.drawings (child_id, level_id, strokes, duration_ms)
    values (p_child, p_level, p_strokes, p_duration_ms);
  end if;
end $$;

grant execute on function public.record_level_result(uuid, text, numeric, boolean, jsonb, int) to authenticated;
