-- ABOVER 2.0 — social schema
-- Opens registration, removes the single-account guard, adds friends, spaces,
-- shared goals, chat, leaderboard and a public profile surface.
-- Applied to project ocudxvkapoolzstxagyu on 2026-12-04.

-- ---------------------------------------------------------------------------
-- 1. Retire the single-account model (and the old owner account)
-- ---------------------------------------------------------------------------

delete from auth.users where lower(email) = 'sukhg1226@gmail.com';

drop trigger if exists enforce_single_account on auth.users;
drop function if exists public.enforce_single_account();
drop function if exists public.abover_has_account();

-- ---------------------------------------------------------------------------
-- 2. Preferences: sound effects
-- ---------------------------------------------------------------------------

alter table public.preferences add column if not exists sounds boolean not null default true;

-- ---------------------------------------------------------------------------
-- 3. Profiles: public handle, status, presence
-- ---------------------------------------------------------------------------

alter table public.profiles add column if not exists status_text text;
alter table public.profiles add column if not exists last_seen timestamptz not null default now();

update public.profiles
set username = lower(regexp_replace(
      coalesce(nullif(username, ''), nullif(display_name, ''), 'user'),
      '[^a-zA-Z0-9_]', '', 'g'))
    || substr(replace(id::text, '-', ''), 1, 4)
where username is null;

alter table public.profiles alter column username set not null;
alter table public.profiles drop constraint if exists profiles_username_format;
alter table public.profiles add constraint profiles_username_format
  check (username ~ '^[a-z0-9_]{3,24}$');

-- New accounts are created from username + password only. The auth email is a
-- synthetic address; it is never stored on the profile or shown anywhere.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  uname text;
begin
  uname := lower(trim(coalesce(new.raw_user_meta_data->>'username', '')));
  if uname = '' then
    uname := 'user' || substr(replace(new.id::text, '-', ''), 1, 6);
  end if;

  insert into public.profiles (id, email, username, display_name, avatar_url)
  values (
    new.id,
    null,
    uname,
    coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), uname),
    null
  );

  insert into public.preferences (user_id) values (new.id)
  on conflict (user_id) do nothing;

  return new;
end $$;

create or replace function public.abover_username_available(p_username text)
returns boolean
language sql security definer stable set search_path = public as $$
  select not exists (
    select 1 from public.profiles where username = lower(trim(p_username))
  )
$$;
grant execute on function public.abover_username_available(text) to anon, authenticated;

-- Safe public surface: no email column, readable by signed-in people.
create or replace view public.public_profiles with (security_invoker = false) as
select id, username, display_name, avatar_url, bio, status_text, last_seen, created_at
from public.profiles;

revoke all on public.public_profiles from anon;
grant select on public.public_profiles to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Friendships
-- ---------------------------------------------------------------------------

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester uuid not null references auth.users(id) on delete cascade,
  addressee uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (requester, addressee),
  check (requester <> addressee)
);

create unique index if not exists friendships_pair_idx
  on public.friendships (least(requester, addressee), greatest(requester, addressee));
create index if not exists friendships_addressee_idx
  on public.friendships (addressee, status);

alter table public.friendships enable row level security;
grant select, insert, update, delete on public.friendships to authenticated;

drop policy if exists friendships_select on public.friendships;
create policy friendships_select on public.friendships for select to authenticated
using (requester = auth.uid() or addressee = auth.uid());

drop policy if exists friendships_insert on public.friendships;
create policy friendships_insert on public.friendships for insert to authenticated
with check (requester = auth.uid() and status = 'pending');

drop policy if exists friendships_update on public.friendships;
create policy friendships_update on public.friendships for update to authenticated
using (addressee = auth.uid()) with check (addressee = auth.uid());

drop policy if exists friendships_delete on public.friendships;
create policy friendships_delete on public.friendships for delete to authenticated
using (requester = auth.uid() or addressee = auth.uid());

create or replace function public.abover_send_friend_request(p_username text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  target uuid;
  existing public.friendships;
begin
  if me is null then raise exception 'Not signed in'; end if;

  select id into target from public.profiles where username = lower(trim(p_username));
  if target is null then return 'not_found'; end if;
  if target = me then return 'self'; end if;

  select * into existing from public.friendships
  where (requester = me and addressee = target)
     or (requester = target and addressee = me)
  limit 1;

  if existing.id is not null then
    if existing.status = 'accepted' then return 'friends'; end if;
    if existing.requester = me then return 'pending'; end if;
    update public.friendships set status = 'accepted', updated_at = now()
    where id = existing.id;
    return 'accepted';
  end if;

  insert into public.friendships (requester, addressee) values (me, target);
  return 'requested';
end $$;
grant execute on function public.abover_send_friend_request(text) to authenticated;

create or replace function public.abover_respond_friend_request(p_id uuid, p_accept boolean)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then return false; end if;
  if p_accept then
    update public.friendships set status = 'accepted', updated_at = now()
    where id = p_id and addressee = me;
  else
    delete from public.friendships where id = p_id and addressee = me;
  end if;
  return found;
end $$;
grant execute on function public.abover_respond_friend_request(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Spaces, members, shared goals
-- ---------------------------------------------------------------------------

create table if not exists public.spaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 60),
  description text,
  emoji text not null default '✨',
  owner_id uuid not null references auth.users(id) on delete cascade,
  invite_code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  created_at timestamptz not null default now()
);

create table if not exists public.space_members (
  space_id uuid not null references public.spaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (space_id, user_id)
);
create index if not exists space_members_user_idx on public.space_members (user_id);

create table if not exists public.space_goals (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 160),
  note text,
  target_date date,
  created_by uuid references auth.users(id) on delete set null,
  completed boolean not null default false,
  completed_by uuid references auth.users(id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists space_goals_space_idx on public.space_goals (space_id, created_at desc);
alter table public.space_goals replica identity full;

create or replace function public.abover_is_member(p_space uuid)
returns boolean
language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.space_members
    where space_id = p_space and user_id = auth.uid()
  )
$$;
grant execute on function public.abover_is_member(uuid) to authenticated;

alter table public.spaces enable row level security;
alter table public.space_members enable row level security;
alter table public.space_goals enable row level security;

grant select, insert, update, delete on public.spaces to authenticated;
grant select, insert, update, delete on public.space_members to authenticated;
grant select, insert, update, delete on public.space_goals to authenticated;

drop policy if exists spaces_select on public.spaces;
create policy spaces_select on public.spaces for select to authenticated
using (public.abover_is_member(id));

drop policy if exists spaces_insert on public.spaces;
create policy spaces_insert on public.spaces for insert to authenticated
with check (owner_id = auth.uid());

drop policy if exists spaces_update on public.spaces;
create policy spaces_update on public.spaces for update to authenticated
using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists spaces_delete on public.spaces;
create policy spaces_delete on public.spaces for delete to authenticated
using (owner_id = auth.uid());

drop policy if exists space_members_select on public.space_members;
create policy space_members_select on public.space_members for select to authenticated
using (user_id = auth.uid() or public.abover_is_member(space_id));

drop policy if exists space_members_delete on public.space_members;
create policy space_members_delete on public.space_members for delete to authenticated
using (user_id = auth.uid() and role = 'member');

drop policy if exists space_goals_select on public.space_goals;
create policy space_goals_select on public.space_goals for select to authenticated
using (public.abover_is_member(space_id));

drop policy if exists space_goals_insert on public.space_goals;
create policy space_goals_insert on public.space_goals for insert to authenticated
with check (public.abover_is_member(space_id) and created_by = auth.uid());

drop policy if exists space_goals_update on public.space_goals;
create policy space_goals_update on public.space_goals for update to authenticated
using (public.abover_is_member(space_id)) with check (public.abover_is_member(space_id));

drop policy if exists space_goals_delete on public.space_goals;
create policy space_goals_delete on public.space_goals for delete to authenticated
using (
  created_by = auth.uid()
  or exists (select 1 from public.spaces s where s.id = space_id and s.owner_id = auth.uid())
);

create or replace function public.abover_create_space(
  p_name text,
  p_description text default null,
  p_emoji text default '✨'
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  sid uuid;
begin
  if me is null then raise exception 'Not signed in'; end if;

  insert into public.spaces (name, description, emoji, owner_id)
  values (
    left(trim(p_name), 60),
    nullif(trim(coalesce(p_description, '')), ''),
    coalesce(nullif(trim(coalesce(p_emoji, '')), ''), '✨'),
    me
  )
  returning id into sid;

  insert into public.space_members (space_id, user_id, role) values (sid, me, 'owner');
  return sid;
end $$;
grant execute on function public.abover_create_space(text, text, text) to authenticated;

create or replace function public.abover_join_space(p_code text)
returns json
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  target public.spaces;
begin
  if me is null then raise exception 'Not signed in'; end if;

  select * into target from public.spaces where invite_code = lower(trim(p_code));
  if target.id is null then
    return json_build_object('status', 'not_found');
  end if;

  insert into public.space_members (space_id, user_id, role)
  values (target.id, me, 'member')
  on conflict (space_id, user_id) do nothing;

  return json_build_object(
    'status', 'joined',
    'space_id', target.id,
    'name', target.name,
    'emoji', target.emoji
  );
end $$;
grant execute on function public.abover_join_space(text) to authenticated;

create or replace function public.abover_rotate_invite(p_space uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  fresh text;
begin
  if not exists (select 1 from public.spaces where id = p_space and owner_id = me) then
    raise exception 'Only the space owner can reset the invite link';
  end if;
  fresh := substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
  update public.spaces set invite_code = fresh where id = p_space;
  return fresh;
end $$;
grant execute on function public.abover_rotate_invite(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Chat messages (space rooms + friend DMs)
-- ---------------------------------------------------------------------------

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  space_id uuid references public.spaces(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  check ((space_id is null) <> (recipient_id is null))
);
create index if not exists messages_space_idx on public.messages (space_id, created_at);
create index if not exists messages_dm_idx on public.messages (sender_id, recipient_id, created_at);

alter table public.messages enable row level security;
grant select, insert, delete on public.messages to authenticated;

drop policy if exists messages_select on public.messages;
create policy messages_select on public.messages for select to authenticated
using (
  (space_id is not null and public.abover_is_member(space_id))
  or (space_id is null and (sender_id = auth.uid() or recipient_id = auth.uid()))
);

drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
with check (
  sender_id = auth.uid()
  and (
    (space_id is not null and public.abover_is_member(space_id))
    or (
      space_id is null
      and recipient_id is not null
      and exists (
        select 1 from public.friendships f
        where f.status = 'accepted'
          and (
            (f.requester = auth.uid() and f.addressee = messages.recipient_id)
            or (f.addressee = auth.uid() and f.requester = messages.recipient_id)
          )
      )
    )
  )
);

drop policy if exists messages_delete on public.messages;
create policy messages_delete on public.messages for delete to authenticated
using (sender_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 7. Leaderboard + friend activity
-- ---------------------------------------------------------------------------

create or replace view public.leaderboard with (security_invoker = false) as
select
  p.id,
  p.username,
  p.display_name,
  p.avatar_url,
  p.status_text,
  (10 * count(t.id) filter (where t.completed))::int as xp,
  (10 * count(t.id) filter (
    where t.completed and t.completed_at >= date_trunc('week', now())
  ))::int as weekly_xp,
  count(t.id) filter (where t.completed)::int as tasks_done
from public.profiles p
left join public.tasks t on t.user_id = p.id
group by p.id;

revoke all on public.leaderboard from anon;
grant select on public.leaderboard to authenticated;

create or replace view public.friend_activity with (security_invoker = false) as
select t.id, t.user_id, t.title, t.due_date, t.completed_at
from public.tasks t
where t.completed
  and exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and (
        (f.requester = t.user_id and f.addressee = auth.uid())
        or (f.addressee = t.user_id and f.requester = auth.uid())
      )
  );

revoke all on public.friend_activity from anon;
grant select on public.friend_activity to authenticated;

create or replace view public.space_leaderboard with (security_invoker = false) as
select
  m.space_id,
  l.id as user_id,
  l.username,
  l.display_name,
  l.avatar_url,
  l.xp,
  l.weekly_xp
from public.space_members m
join public.leaderboard l on l.id = m.user_id
where public.abover_is_member(m.space_id);

revoke all on public.space_leaderboard from anon;
grant select on public.space_leaderboard to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Realtime for chat and shared goals
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages') then
    alter publication supabase_realtime add table public.messages;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'space_goals') then
    alter publication supabase_realtime add table public.space_goals;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'friendships') then
    alter publication supabase_realtime add table public.friendships;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'space_members') then
    alter publication supabase_realtime add table public.space_members;
  end if;
end $$;
