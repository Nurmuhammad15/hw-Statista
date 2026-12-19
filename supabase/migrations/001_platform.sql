-- Run once in Supabase SQL Editor. Existing homework/group tables are preserved.
create extension if not exists pgcrypto;

create table if not exists public.teacher_accounts (
  id uuid primary key default gen_random_uuid(),
  login text not null unique,
  display_name text not null,
  password_hash text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.teacher_accounts enable row level security;
revoke all on public.teacher_accounts from anon, authenticated;

create table if not exists public.online_lessons (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  group_name text not null,
  teacher_name text not null,
  scheduled_at timestamptz not null,
  duration_minutes int not null default 60 check(duration_minutes between 15 and 240),
  status text not null default 'scheduled' check(status in ('scheduled','live','ended')),
  room_id text,
  teacher_token text,
  student_token text,
  created_at timestamptz not null default now()
);
alter table public.online_lessons add column if not exists room_id text;
alter table public.online_lessons add column if not exists teacher_token text;
alter table public.online_lessons add column if not exists student_token text;
create index if not exists online_lessons_group_date_idx on public.online_lessons(group_name, scheduled_at);
alter table public.online_lessons enable row level security;
revoke all on public.online_lessons from anon, authenticated;

create or replace function public.student_login(p_group text, p_student text, p_password text)
returns boolean language plpgsql security definer set search_path = public as $$
declare stored text; roster_ok boolean;
begin
  select exists(select 1 from public.groups g, jsonb_array_elements_text(coalesce(g.students,'[]'::jsonb)) s
    where g.name=p_group and lower(trim(s))=lower(trim(p_student))) into roster_ok;
  if not roster_ok then return false; end if;
  select sa.password into stored from public.student_auth sa where sa.group_name=p_group and sa.student_name=p_student limit 1;
  if stored is null then
    if lower(trim(p_password)) <> 'student123' then return false; end if;
    insert into public.student_auth(group_name,student_name,password,created_at)
    values(p_group,p_student,'student123',(extract(epoch from now())*1000)::bigint)
    on conflict(group_name,student_name) do nothing;
    return true;
  end if;
  return lower(trim(stored))=lower(trim(p_password));
end; $$;

create or replace function public.teacher_login(p_login text, p_password text)
returns table(id uuid, display_name text) language sql security definer set search_path = public as $$
  select t.id,t.display_name from public.teacher_accounts t
  where lower(t.login)=lower(trim(p_login)) and t.active and t.password_hash=crypt(p_password,t.password_hash)
$$;

drop function if exists public.list_student_lessons(text,text);
drop function if exists public.list_student_lessons(text,text,text);
create function public.list_student_lessons(p_group text, p_student text, p_password text)
returns table(id uuid,title text,group_name text,teacher_name text,scheduled_at timestamptz,duration_minutes int,status text,room_id text,student_token text)
language plpgsql security definer set search_path = public as $$
begin
  if not public.student_login(p_group,p_student,p_password) then
    raise exception 'Student is not enrolled in this group';
  end if;
  return query select l.id,l.title,l.group_name,l.teacher_name,l.scheduled_at,l.duration_minutes,l.status,l.room_id,l.student_token
    from public.online_lessons l where l.group_name=p_group order by l.scheduled_at;
end; $$;

create or replace function public.list_teacher_lessons(p_login text, p_password text)
returns setof public.online_lessons language plpgsql security definer set search_path = public as $$
begin
  if not exists(select 1 from public.teacher_accounts t where lower(t.login)=lower(trim(p_login)) and t.active and t.password_hash=crypt(p_password,t.password_hash)) then
    raise exception 'Teacher authentication failed';
  end if;
  return query select * from public.online_lessons order by scheduled_at;
end; $$;

drop function if exists public.create_group_lesson(text,text,text,text,timestamptz,int);
drop function if exists public.create_group_lesson(text,text,text,text,timestamptz,int,text,text,text);
create function public.create_group_lesson(p_login text, p_password text, p_group text, p_title text, p_scheduled_at timestamptz, p_duration int, p_room_id text, p_teacher_token text, p_student_token text)
returns public.online_lessons language plpgsql security definer set search_path = public as $$
declare t public.teacher_accounts; created public.online_lessons;
begin
  select * into t from public.teacher_accounts where lower(login)=lower(trim(p_login)) and active and password_hash=crypt(p_password,password_hash);
  if t.id is null then raise exception 'Teacher authentication failed'; end if;
  if not exists(select 1 from public.groups where name=p_group) then raise exception 'Group does not exist'; end if;
  insert into public.online_lessons(title,group_name,teacher_name,scheduled_at,duration_minutes,room_id,teacher_token,student_token)
    values(trim(p_title),p_group,t.display_name,p_scheduled_at,p_duration,p_room_id,p_teacher_token,p_student_token) returning * into created;
  return created;
end; $$;

grant execute on function public.student_login(text,text,text) to anon, authenticated;
grant execute on function public.teacher_login(text,text) to anon, authenticated;
grant execute on function public.list_student_lessons(text,text,text) to anon, authenticated;
grant execute on function public.list_teacher_lessons(text,text) to anon, authenticated;
grant execute on function public.create_group_lesson(text,text,text,text,timestamptz,int,text,text,text) to anon, authenticated;

-- Add one actual teacher account (replace credentials before running):
-- insert into public.teacher_accounts(login,display_name,password_hash)
-- values ('your-teacher-login','Teacher Name',crypt('choose-a-strong-password',gen_salt('bf')));
