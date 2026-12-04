-- ABOVER — initial schema
-- Applied to project ocudxvkapoolzstxagyu on 2026-12-04.
-- Run in the Supabase SQL editor or with `supabase db push`.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  username text unique,
  display_name text,
  avatar_url text,
  bio text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'light',
  accent text not null default 'plum',
  week_starts_on int not null default 1,
  default_view text not null default 'month',
  animations boolean not null default true,
  notifications boolean not null default true,
  reminder_days int not null default 3,
  compact boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.examinations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  exam_date date not null,
  description text,
  details text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists examinations_user_date_idx on public.examinations (user_id, exam_date);

create table if not exists public.task_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  color text not null default '#9C6B7E',
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  due_date date,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  completed boolean not null default false,
  completed_at timestamptz,
  category_id uuid references public.task_categories(id) on delete set null,
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists tasks_user_due_idx on public.tasks (user_id, due_date);

create table if not exists public.subtasks (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  title text not null,
  completed boolean not null default false,
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists subtasks_task_idx on public.subtasks (task_id);

create table if not exists public.checklists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  checklist_id uuid not null references public.checklists(id) on delete cascade,
  content text not null,
  completed boolean not null default false,
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists checklist_items_list_idx on public.checklist_items (checklist_id);

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Untitled note',
  content text not null default '',
  pinned boolean not null default false,
  archived boolean not null default false,
  color text not null default 'default',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists notes_user_idx on public.notes (user_id, updated_at desc);

create table if not exists public.personal_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text,
  icon text not null default 'table',
  position int not null default 0,
  last_viewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.list_columns (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.personal_lists(id) on delete cascade,
  name text not null,
  type text not null default 'text' check (type in ('text', 'checkbox', 'number', 'date', 'select')),
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists list_columns_list_idx on public.list_columns (list_id);

create table if not exists public.list_rows (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.personal_lists(id) on delete cascade,
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists list_rows_list_idx on public.list_rows (list_id);

create table if not exists public.list_cells (
  id uuid primary key default gen_random_uuid(),
  row_id uuid not null references public.list_rows(id) on delete cascade,
  column_id uuid not null references public.list_columns(id) on delete cascade,
  value text not null default '',
  checked boolean not null default false,
  unique (row_id, column_id)
);

create table if not exists public.calendar_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  entry_date date not null,
  notes text,
  color text,
  source_type text not null default 'manual' check (source_type in ('manual', 'examination', 'task')),
  source_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, source_type, source_id)
);
create index if not exists calendar_entries_user_date_idx on public.calendar_entries (user_id, entry_date);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text,
  kind text not null default 'reminder',
  link text,
  dedupe_key text,
  read boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);

-- ---------------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger preferences_updated_at before update on public.preferences for each row execute function public.set_updated_at();
create trigger examinations_updated_at before update on public.examinations for each row execute function public.set_updated_at();
create trigger tasks_updated_at before update on public.tasks for each row execute function public.set_updated_at();
create trigger checklists_updated_at before update on public.checklists for each row execute function public.set_updated_at();
create trigger notes_updated_at before update on public.notes for each row execute function public.set_updated_at();
create trigger personal_lists_updated_at before update on public.personal_lists for each row execute function public.set_updated_at();
create trigger calendar_entries_updated_at before update on public.calendar_entries for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.preferences enable row level security;
alter table public.examinations enable row level security;
alter table public.task_categories enable row level security;
alter table public.tasks enable row level security;
alter table public.subtasks enable row level security;
alter table public.checklists enable row level security;
alter table public.checklist_items enable row level security;
alter table public.notes enable row level security;
alter table public.personal_lists enable row level security;
alter table public.list_columns enable row level security;
alter table public.list_rows enable row level security;
alter table public.list_cells enable row level security;
alter table public.calendar_entries enable row level security;
alter table public.notifications enable row level security;

grant usage on schema public to anon, authenticated;
grant all on all tables in schema public to authenticated;

create policy own_profile_select on public.profiles for select using (id = auth.uid());
create policy own_profile_insert on public.profiles for insert with check (id = auth.uid());
create policy own_profile_update on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

create policy own_preferences on public.preferences for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_examinations on public.examinations for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_categories on public.task_categories for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_tasks on public.tasks for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_checklists on public.checklists for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_notes on public.notes for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_lists on public.personal_lists for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_calendar on public.calendar_entries for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_notifications on public.notifications for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy own_subtasks on public.subtasks for all
using (exists (select 1 from public.tasks t where t.id = subtasks.task_id and t.user_id = auth.uid()))
with check (exists (select 1 from public.tasks t where t.id = subtasks.task_id and t.user_id = auth.uid()));

create policy own_checklist_items on public.checklist_items for all
using (exists (select 1 from public.checklists c where c.id = checklist_items.checklist_id and c.user_id = auth.uid()))
with check (exists (select 1 from public.checklists c where c.id = checklist_items.checklist_id and c.user_id = auth.uid()));

create policy own_list_columns on public.list_columns for all
using (exists (select 1 from public.personal_lists l where l.id = list_columns.list_id and l.user_id = auth.uid()))
with check (exists (select 1 from public.personal_lists l where l.id = list_columns.list_id and l.user_id = auth.uid()));

create policy own_list_rows on public.list_rows for all
using (exists (select 1 from public.personal_lists l where l.id = list_rows.list_id and l.user_id = auth.uid()))
with check (exists (select 1 from public.personal_lists l where l.id = list_rows.list_id and l.user_id = auth.uid()));

create policy own_list_cells on public.list_cells for all
using (exists (select 1 from public.list_rows r join public.personal_lists l on l.id = r.list_id where r.id = list_cells.row_id and l.user_id = auth.uid()))
with check (exists (select 1 from public.list_rows r join public.personal_lists l on l.id = r.list_id where r.id = list_cells.row_id and l.user_id = auth.uid()));

-- ---------------------------------------------------------------------------
-- Single-account guard + automatic profile/preferences creation
-- ---------------------------------------------------------------------------

create or replace function public.abover_has_account() returns boolean
language sql security definer set search_path = public as $$ select exists (select 1 from auth.users) $$;
grant execute on function public.abover_has_account() to anon, authenticated;

create or replace function public.enforce_single_account() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from auth.users) then
    raise exception 'ABOVER is a single-account application. Registration is closed.';
  end if;
  return new;
end $$;

create trigger enforce_single_account before insert on auth.users
for each row execute function public.enforce_single_account();

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, coalesce(split_part(new.email, '@', 1), 'Me'))
  on conflict (id) do nothing;
  insert into public.preferences (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Calendar synchronisation (single source of truth, no duplicate copies)
-- ---------------------------------------------------------------------------

create or replace function public.sync_examination_calendar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    delete from public.calendar_entries where source_type = 'examination' and source_id = old.id;
    return old;
  end if;
  insert into public.calendar_entries (user_id, title, entry_date, notes, source_type, source_id)
  values (new.user_id, new.name, new.exam_date, coalesce(new.description, new.details), 'examination', new.id)
  on conflict (user_id, source_type, source_id) do update
    set title = excluded.title, entry_date = excluded.entry_date, notes = excluded.notes;
  return new;
end $$;

create trigger examinations_calendar_sync after insert or update on public.examinations
for each row execute function public.sync_examination_calendar();
create trigger examinations_calendar_delete after delete on public.examinations
for each row execute function public.sync_examination_calendar();

create or replace function public.sync_task_calendar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    delete from public.calendar_entries where source_type = 'task' and source_id = old.id;
    return old;
  end if;
  if new.due_date is null then
    delete from public.calendar_entries where source_type = 'task' and source_id = new.id;
    return new;
  end if;
  insert into public.calendar_entries (user_id, title, entry_date, notes, source_type, source_id)
  values (new.user_id, new.title, new.due_date, new.description, 'task', new.id)
  on conflict (user_id, source_type, source_id) do update
    set title = excluded.title, entry_date = excluded.entry_date, notes = excluded.notes;
  return new;
end $$;

create trigger tasks_calendar_sync after insert or update on public.tasks
for each row execute function public.sync_task_calendar();
create trigger tasks_calendar_delete after delete on public.tasks
for each row execute function public.sync_task_calendar();

-- ---------------------------------------------------------------------------
-- Reminder generation (idempotent, per day)
-- ---------------------------------------------------------------------------

create or replace function public.abover_sync_reminders(p_days int default 7) returns int
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  r record;
  added int := 0;
  affected bigint;
  window_end date := current_date + greatest(coalesce(p_days, 7), 1);
begin
  if uid is null then return 0; end if;
  for r in
    select * from (
      select 'exam-' || e.id::text || '-' || current_date::text as dkey,
             'Examination approaching' as ntitle,
             e.name || ' is on ' || to_char(e.exam_date, 'DD Mon YYYY') as nbody,
             '/examinations' as nlink
      from public.examinations e
      where e.user_id = uid and e.exam_date >= current_date and e.exam_date <= window_end
      union all
      select 'task-' || t.id::text || '-' || current_date::text, 'Task due today', t.title, '/tasks'
      from public.tasks t
      where t.user_id = uid and t.completed = false and t.due_date = current_date
      union all
      select 'overdue-' || t.id::text || '-' || current_date::text, 'Task overdue', t.title, '/tasks'
      from public.tasks t
      where t.user_id = uid and t.completed = false and t.due_date < current_date
    ) q
  loop
    insert into public.notifications (user_id, title, body, kind, link, dedupe_key)
    values (uid, r.ntitle, r.nbody, 'reminder', r.nlink, r.dkey)
    on conflict (user_id, dedupe_key) do nothing;
    get diagnostics affected = row_count;
    if affected > 0 then added := added + 1; end if;
  end loop;
  return added;
end $$;
grant execute on function public.abover_sync_reminders(int) to authenticated;
