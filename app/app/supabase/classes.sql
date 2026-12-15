-- AakiBookie: classes, teachers, homework and the 50-seat limit.
-- Run ONCE in Supabase > SQL Editor > New query (after schema.sql). Safe to re-run.

-- 1. Join-code generator (6 characters, no look-alike letters) ---------------
create or replace function public.make_join_code() returns text
language plpgsql security definer set search_path = public as $$
declare
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text; i int;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(chars, 1 + floor(random() * length(chars))::int, 1);
    end loop;
    exit when not exists (select 1 from public.classes where join_code = code);
  end loop;
  return code;
end $$;

-- 2. Tables --------------------------------------------------------------------
create table if not exists public.teachers (
  user_id      uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  seat_limit   int  not null default 50 check (seat_limit between 1 and 500),
  created_at   timestamptz not null default now()
);

create table if not exists public.classes (
  id         uuid primary key default gen_random_uuid(),
  teacher_id uuid not null default auth.uid() references public.teachers(user_id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 60),
  join_code  text not null unique default public.make_join_code(),
  created_at timestamptz not null default now()
);

create table if not exists public.class_members (
  class_id  uuid not null references public.classes(id)  on delete cascade,
  child_id  uuid not null references public.children(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (class_id, child_id)
);

create table if not exists public.assignments (
  id         uuid primary key default gen_random_uuid(),
  class_id   uuid not null references public.classes(id) on delete cascade,
  level_id   text not null,
  title      text not null check (char_length(title) between 1 and 80),
  due_at     timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists class_members_child_idx on public.class_members (child_id);
create index if not exists assignments_class_idx   on public.assignments (class_id);

-- 3. Helper functions used by the security rules ------------------------------------
-- security definer = they read the tables without triggering the rules again (avoids loops).
create or replace function public.owns_class(p_class uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.classes where id = p_class and teacher_id = auth.uid());
$$;
create or replace function public.owns_child(p_child uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.children where id = p_child and parent_id = auth.uid());
$$;
create or replace function public.teaches_child(p_child uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.class_members m join public.classes c on c.id = m.class_id
                 where m.child_id = p_child and c.teacher_id = auth.uid());
$$;
create or replace function public.parent_in_class(p_class uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.class_members m join public.children ch on ch.id = m.child_id
                 where m.class_id = p_class and ch.parent_id = auth.uid());
$$;

-- 4. Row Level Security ---------------------------------------------------------------------
alter table public.teachers      enable row level security;
alter table public.classes       enable row level security;
alter table public.class_members enable row level security;
alter table public.assignments   enable row level security;

-- Teachers can read and register themselves. They cannot edit seat_limit (no update policy).
drop policy if exists "teacher reads self" on public.teachers;
create policy "teacher reads self" on public.teachers
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "teacher registers self" on public.teachers;
create policy "teacher registers self" on public.teachers
  for insert to authenticated with check (user_id = auth.uid() and seat_limit = 50);

drop policy if exists "teacher owns classes" on public.classes;
create policy "teacher owns classes" on public.classes
  for all to authenticated using (teacher_id = auth.uid()) with check (teacher_id = auth.uid());
drop policy if exists "parent sees class" on public.classes;
create policy "parent sees class" on public.classes
  for select to authenticated using (public.parent_in_class(id));

-- Members are added ONLY through join_class() below (no insert policy on purpose).
drop policy if exists "see memberships" on public.class_members;
create policy "see memberships" on public.class_members
  for select to authenticated using (public.owns_class(class_id) or public.owns_child(child_id));
drop policy if exists "remove memberships" on public.class_members;
create policy "remove memberships" on public.class_members
  for delete to authenticated using (public.owns_class(class_id) or public.owns_child(child_id));

drop policy if exists "teacher owns assignments" on public.assignments;
create policy "teacher owns assignments" on public.assignments
  for all to authenticated using (public.owns_class(class_id)) with check (public.owns_class(class_id));
drop policy if exists "parent sees assignments" on public.assignments;
create policy "parent sees assignments" on public.assignments
  for select to authenticated using (public.parent_in_class(class_id));

-- A teacher can READ (never edit) the children, progress and drawings of kids in their classes.
drop policy if exists "teacher reads roster children" on public.children;
create policy "teacher reads roster children" on public.children
  for select to authenticated using (public.teaches_child(id));
drop policy if exists "teacher reads roster progress" on public.progress;
create policy "teacher reads roster progress" on public.progress
  for select to authenticated using (public.teaches_child(child_id));
drop policy if exists "teacher reads roster drawings" on public.drawings;
create policy "teacher reads roster drawings" on public.drawings
  for select to authenticated using (public.teaches_child(child_id));

-- 5. Joining a class, with the seat limit ----------------------------------------------------
-- The seat limit counts DIFFERENT children across ALL of one teacher's classes
-- (the package is "up to 50 learners" per teacher account).
create or replace function public.join_class(p_code text, p_child uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_class public.classes%rowtype;
  v_limit int;
  v_used  int;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if not exists (select 1 from public.children where id = p_child and parent_id = auth.uid()) then
    raise exception 'not_your_child';
  end if;

  select * into v_class from public.classes where join_code = upper(trim(p_code));
  if not found then raise exception 'bad_code'; end if;

  if exists (select 1 from public.class_members where class_id = v_class.id and child_id = p_child) then
    return jsonb_build_object('class_id', v_class.id, 'name', v_class.name, 'already', true);
  end if;

  perform pg_advisory_xact_lock(hashtext(v_class.teacher_id::text));   -- stops two joins racing past the limit
  select seat_limit into v_limit from public.teachers where user_id = v_class.teacher_id;
  select count(distinct m.child_id) into v_used
    from public.class_members m join public.classes c on c.id = m.class_id
   where c.teacher_id = v_class.teacher_id;
  if v_used >= coalesce(v_limit, 50) then raise exception 'class_full'; end if;

  insert into public.class_members (class_id, child_id) values (v_class.id, p_child);
  return jsonb_build_object('class_id', v_class.id, 'name', v_class.name, 'already', false);
end $$;

-- Only signed-in users may call these.
revoke execute on function public.join_class(text, uuid) from public, anon;
grant  execute on function public.join_class(text, uuid) to authenticated;
revoke execute on function public.owns_class(uuid), public.owns_child(uuid),
                           public.teaches_child(uuid), public.parent_in_class(uuid) from public, anon;
grant  execute on function public.owns_class(uuid), public.owns_child(uuid),
                           public.teaches_child(uuid), public.parent_in_class(uuid) to authenticated;
