-- Admins can ban a student for some days, or delete the account and keep it from coming back. The owner can see every party and who is in it.
-- Safe to run more than once.

alter table public.profiles add column if not exists banned_until timestamptz;
alter table public.profiles add column if not exists ban_reason text not null default '';

-- Accounts an admin deleted. The Google or Microsoft number of the account is kept too, so a changed email does not get around it.
create table if not exists public.blocked (
  email text primary key,
  accounts text[] not null default '{}',
  name text not null default '',
  reason text not null default '',
  created_at timestamptz not null default now()
);
alter table public.blocked enable row level security;
revoke all on public.blocked from anon, authenticated;
grant select, delete on public.blocked to authenticated;
drop policy if exists "admins read blocked" on public.blocked;
create policy "admins read blocked" on public.blocked for select to authenticated using ((select private.is_admin()));
drop policy if exists "admins unblock" on public.blocked;
create policy "admins unblock" on public.blocked for delete to authenticated using ((select private.is_admin()));

-- Runs inside sign-up, like private.on_new_user: refusing here means no account is created.
create or replace function private.on_blocked_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.blocked b where b.email = lower(btrim(new.email))
      or b.accounts && array_remove(array[new.raw_user_meta_data ->> 'sub', new.raw_user_meta_data ->> 'provider_id'], null)) then
    raise exception 'cusp_not_allowed';
  end if;
  return new;
end $$;
drop trigger if exists cusp_blocked_user on auth.users;
create trigger cusp_blocked_user before insert on auth.users for each row execute function private.on_blocked_user();

-- Every permission goes through these three, so a ban counts everywhere from the moment it is set.
create or replace function private.is_active() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where id = (select auth.uid()) and active and (banned_until is null or banned_until <= now())) $$;
create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where id = (select auth.uid()) and active and (banned_until is null or banned_until <= now()) and role in ('admin', 'owner')) $$;
create or replace function private.is_owner() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where id = (select auth.uid()) and active and (banned_until is null or banned_until <= now()) and role = 'owner') $$;

create or replace function public.seen() returns void
language sql security definer set search_path = '' as $$
  update public.profiles set last_seen_at = now()
  where id = (select auth.uid()) and active and (banned_until is null or banned_until <= now()) and (last_seen_at is null or last_seen_at < now() - interval '30 seconds')
$$;
create or replace function public.server_devices(p_users uuid[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('user', d.user_id, 'endpoint', d.endpoint, 'keys', jsonb_build_object('p256dh', d.p256dh, 'auth', d.auth))), '[]')
  from public.devices d join public.profiles p on p.id = d.user_id and p.active and (p.banned_until is null or p.banned_until <= now()) where d.user_id = any (p_users)
$$;

-- The student an admin is about to act on. Admins and owners are safe here: an owner takes their admin rights away first.
create or replace function private.student(p_user uuid) returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare p public.profiles;
begin
  if not private.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  select * into p from public.profiles where id = p_user for update;
  if p.id is null then raise exception 'That account no longer exists'; end if;
  if p.role <> 'student' then raise exception 'This is an admin. An owner has to remove them from the admins first'; end if;
  return p;
end $$;

-- 0 days ends a ban.
create or replace function public.admin_ban(p_user uuid, p_days int, p_reason text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles := private.student(p_user);
begin
  if p_days is null or p_days not between 0 and 3650 then raise exception 'Choose between 1 and 3650 days'; end if;
  update public.profiles set banned_until = case when p_days > 0 then now() + make_interval(days => p_days) end,
    ban_reason = case when p_days > 0 then left(btrim(coalesce(p_reason, '')), 300) else '' end where id = p.id;
end $$;

create or replace function public.admin_delete(p_user uuid, p_reason text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles := private.student(p_user); r record; v_next uuid;
begin
  insert into public.blocked (email, accounts, name, reason)
  values (p.email, array(select provider_id from auth.identities where user_id = p.id and provider in ('google', 'azure')), p.full_name, left(btrim(coalesce(p_reason, '')), 300))
  on conflict (email) do update set accounts = excluded.accounts, name = excluded.name, reason = excluded.reason, created_at = now();
  -- a party passes to its next member, as when someone leaves
  for r in select id from public.parties where id in (select party_id from public.party_members where user_id = p.id) order by id for update loop
    delete from public.party_members where party_id = r.id and user_id = p.id;
    v_next := (select user_id from public.party_members where party_id = r.id order by joined_at limit 1);
    if v_next is null then delete from public.parties where id = r.id;
    else update public.parties set owner_id = v_next where id = r.id and owner_id = p.id; end if;
  end loop;
  delete from auth.users where id = p.id;
end $$;

-- Every party and its members, the newest activity first. Says how many messages there are, never what they say.
create or replace function public.owner_parties() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_owner() then raise exception 'Owners only' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(x order by coalesce(x.last_message, x.created) desc, x.id), '[]') from (
    select p.id, p.name, p.created_at as created, p.owner_id as owner,
      (select count(*) from public.party_messages m where m.party_id = p.id and not m.gone) as messages,
      (select max(m.created_at) from public.party_messages m where m.party_id = p.id and not m.gone) as last_message,
      (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'name', coalesce(nullif(u.full_name, ''), u.email), 'email', u.email, 'joined', pm.joined_at,
          'last_seen', u.last_seen_at, 'online', private.is_online(u.last_seen_at)) order by u.id <> p.owner_id, pm.joined_at), '[]')
        from public.party_members pm join public.profiles u on u.id = pm.user_id where pm.party_id = p.id) as members
    from public.parties p) x);
end $$;

revoke execute on function private.on_blocked_user(), private.student(uuid) from public, anon, authenticated;
revoke execute on function public.admin_ban(uuid, int, text), public.admin_delete(uuid, text) from public, anon;
grant execute on function public.admin_ban(uuid, int, text), public.admin_delete(uuid, text) to authenticated;
revoke execute on function public.server_devices(uuid[]) from public, anon, authenticated;
grant execute on function public.server_devices(uuid[]) to service_role;
revoke execute on function public.owner_parties() from public, anon;
grant execute on function public.owner_parties() to authenticated;
notify pgrst, 'reload schema';
