-- Nicknames for the weekly board, a hello when someone joins a party, and email about party messages.
-- Needs 0011. Safe to run more than once. If you ever run an older file again, run this one again after it.

-- ---------------------------------------------------------------- nicknames

alter table public.profiles add column if not exists nickname text;
alter table public.profiles add column if not exists board_asked boolean not null default false; -- they chose how to appear; until then the board shows the nickname
update public.profiles set board_asked = true where not show_name and not board_asked;
grant update (board_asked) on public.profiles to authenticated;

-- Always from this list, so nobody can write something rude or borrow a classmate's name.
create or replace function private.pick_nickname() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare v text;
  a text[] := string_to_array('Sleepy,Turbo,Caffeinated,Sneaky,Golden,Cosmic,Brave,Grumpy,Dancing,Flying,Invisible,Midnight,Royal,Electric,Lucky,Dramatic,Spicy,Crunchy,Secret,Wandering,Fearless,Polished,Minty,Shiny,Cheerful,Chill,Speedy,Mighty,Silent,Curious,Confused,Legendary,Stubborn,Bouncy,Sparkling,Hungry', ',');
  n text[] := string_to_array('Molar,Canine,Incisor,Premolar,Wisdom Tooth,Milk Tooth,Enamel,Dentin,Crown,Bridge,Implant,Bracket,Floss,Toothbrush,Mirror,Probe,Plaster,Alginate,Gypsum,Cusp,Fissure,Bur,Retainer,Articulator,Mouthwash,Filling,Ameloblast,Osteoblast,Neutrophil,Macrophage', ',');
begin
  for i in 1..60 loop
    v := a[1 + floor(random() * array_length(a, 1))::int] || ' ' || n[1 + floor(random() * array_length(n, 1))::int];
    exit when not exists (select 1 from public.profiles where nickname = v);
  end loop;
  return v;
end $$;
do $$ declare r record; begin for r in select id from public.profiles where nickname is null loop update public.profiles set nickname = private.pick_nickname() where id = r.id; end loop; end $$;
create or replace function private.on_new_profile_nickname() returns trigger
language plpgsql security definer set search_path = '' as $$ begin new.nickname := coalesce(new.nickname, private.pick_nickname()); return new; end $$;
drop trigger if exists new_profile_nickname on public.profiles;
create trigger new_profile_nickname before insert on public.profiles for each row execute function private.on_new_profile_nickname();

create or replace function public.new_nickname() returns text
language sql volatile security definer set search_path = '' as $$ update public.profiles set nickname = private.pick_nickname() where id = private.me() returning nickname $$;

create or replace function private.board_name(p public.profiles) returns text
language sql stable set search_path = '' as $$ select case when p.show_name and p.board_asked then p.full_name else coalesce(p.nickname, 'A student') end $$;

-- Someone in the top three who has not chosen yet: their place and both names. Otherwise null.
create or replace function public.board_ask() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := private.me(); p public.profiles; v_week date := private.week_of((now() at time zone 'Africa/Cairo')::date); v_place int;
begin
  select * into p from public.profiles where id = v_me;
  if p.board_asked or p.role <> 'student' or v_week < (select (value #>> '{}')::date from public.server_state where key = 'board_from') then return null; end if;
  select r.place into v_place from private.week_rank(v_week) r where r.user_id = v_me and r.place <= 3;
  return case when v_place is not null then jsonb_build_object('place', v_place, 'name', p.full_name, 'nickname', p.nickname) end;
end $$;

-- As in 0011, with nicknames.
create or replace function public.week_board() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.me(); v_today date := (now() at time zone 'Africa/Cairo')::date; v_week date := private.week_of(v_today); v_last date := v_week - 7;
  v_from date := (select (value #>> '{}')::date from public.server_state where key = 'board_from'); v_role text := (select role::text from public.profiles where id = v_me);
begin
  if v_week < v_from then return jsonb_build_object('starts', v_from, 'today', v_today, 'top', '[]'::jsonb, 'last', '[]'::jsonb, 'people', 0, 'role', v_role); end if;
  -- the first visit of a new week closes the last one
  if v_last >= v_from then
    insert into public.server_state as s values ('board_closed', to_jsonb(v_last::text)) on conflict (key) do update set value = excluded.value where s.value #>> '{}' < excluded.value #>> '{}';
    if found then
      with won as (insert into public.board_places (week, place, user_id, correct, answered) select v_last, r.place, r.user_id, r.correct, r.answered from private.week_rank(v_last) r where r.place <= 3 on conflict do nothing returning *)
      insert into public.notices (user_id, kind, title, body, url) select w.user_id, 'news', 'You finished ' || (array['1st', '2nd', '3rd'])[w.place] || ' last week', w.correct || ' correct answers. Well done!', '/home#board' from won w;
    end if;
  end if;
  return (with r as materialized (select * from private.week_rank(v_week)), me as (select * from r where user_id = v_me)
    select jsonb_build_object('starts', null, 'today', v_today, 'ends', v_week + 7, 'role', v_role, 'people', (select count(*) from r),
      'top', (select coalesce(jsonb_agg(jsonb_build_object('place', r.place, 'name', private.board_name(p), 'correct', r.correct, 'answered', r.answered, 'me', r.user_id = v_me) order by r.place), '[]') from r join public.profiles p on p.id = r.user_id where r.place <= 3),
      'as', (select private.board_name(p) from public.profiles p where p.id = v_me),
      'me', (select jsonb_build_object('place', place, 'correct', correct, 'answered', answered) from me),
      'above', (select r.correct from r join me on r.place = me.place - 1),
      'last', (select coalesce(jsonb_agg(jsonb_build_object('place', b.place, 'name', private.board_name(p), 'correct', b.correct, 'me', b.user_id = v_me) order by b.place), '[]') from public.board_places b join public.profiles p on p.id = b.user_id where b.week = v_last)));
end $$;

-- ---------------------------------------------------------------- joining a party

alter table public.party_messages add column if not exists kind text not null default 'say' check (kind in ('say', 'join'));
alter table public.notices drop constraint if exists notices_kind_check;
alter table public.notices add constraint notices_kind_check check (kind in ('news', 'report', 'badge', 'party'));

create or replace function public.join_party(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.me(); v_id uuid; v_owner uuid; v_party text;
begin
  select id, owner_id, name into v_id, v_owner, v_party from public.parties where code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) for update;
  if v_id is null then raise exception 'No party has that code'; end if;
  if exists (select 1 from public.party_members where party_id = v_id and user_id = v_me) then return v_id; end if;
  if (select count(*) from public.party_members where user_id = v_me) >= 10 then raise exception 'You can be in 10 parties at most'; end if;
  if (select count(*) from public.party_members where party_id = v_id) >= 30 then raise exception 'That party is full'; end if;
  insert into public.party_members (party_id, user_id) values (v_id, v_me);
  -- said once a day at most, so leaving and joining again is not a way to bother people
  if not exists (select 1 from public.party_messages where party_id = v_id and user_id = v_me and kind = 'join' and created_at > now() - interval '1 day') then
    insert into public.party_messages (party_id, user_id, body, kind) values (v_id, v_me, 'joined the party', 'join');
    insert into public.notices (user_id, kind, title, body, url)
      select v_owner, 'party', left(coalesce(nullif(full_name, ''), 'Someone'), 60) || ' joined ' || v_party, 'Say hello in the party.', '/parties/' || v_id from public.profiles where id = v_me;
  end if;
  return v_id;
end $$;
-- For the owner's phone: who just joined. Null if it was not just now.
create or replace function public.server_party_joined(p_party uuid, p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('owner', p.owner_id, 'party', p.name, 'by', u.full_name) from public.parties p join public.profiles o on o.id = p.owner_id and o.tell_messages join public.profiles u on u.id = p_user
  where p.id = p_party and p.owner_id <> p_user and exists (select 1 from public.party_messages c where c.party_id = p.id and c.user_id = p_user and c.kind = 'join' and c.created_at > now() - interval '20 seconds')
$$;

-- As in 0003, 0005 and 0008: someone joining is not an unread message.
create or replace function public.party_chat(p_party uuid, p_before bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.member(p_party);
begin
  if p_before is null then
    update public.party_members set read_at = clock_timestamp() where party_id = p_party and user_id = v_me
      and exists (select 1 from public.party_messages c where c.party_id = p_party and c.user_id <> v_me and c.created_at > read_at);
  end if;
  return (select coalesce(jsonb_agg(x order by x.id), '[]') from (
    select c.id, c.kind, c.body, c.created_at as at, p.full_name as name, c.user_id = v_me as me
    from public.party_messages c join public.profiles p on p.id = c.user_id
    where c.party_id = p_party and not c.gone and (p_before is null or c.id < p_before) order by c.id desc limit 50) x);
end $$;
create or replace function public.party_say(p_party uuid, p_body text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.member(p_party); v_id bigint;
begin
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 1000 then raise exception 'Write a message of up to 1000 letters'; end if;
  if (select count(*) from public.party_messages where user_id = v_me and kind = 'say' and created_at > now() - interval '1 minute') >= 15
    or (select count(*) from public.party_messages where user_id = v_me and kind = 'say' and created_at > now() - interval '1 day') >= 500 then raise exception 'You are sending messages too fast. Wait a little'; end if;
  delete from public.party_messages where user_id = v_me and gone and created_at < now() - interval '1 day';
  insert into public.party_messages (party_id, user_id, body) values (p_party, v_me, btrim(p_body)) returning id into v_id;
  return v_id;
end $$;
create or replace function public.server_message_audience(p_message bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('party', y.name, 'party_id', y.id, 'by', a.full_name, 'body', c.body, 'users', (
    select coalesce(jsonb_agg(m.user_id), '[]') from public.party_members m join public.profiles p on p.id = m.user_id
    where m.party_id = c.party_id and m.user_id <> c.user_id and p.tell_messages
      and (select count(*) from public.party_messages z where z.party_id = c.party_id and z.user_id <> m.user_id and z.kind = 'say' and z.created_at > m.read_at and z.id <= c.id) = 1))
  from public.party_messages c join public.parties y on y.id = c.party_id join public.profiles a on a.id = c.user_id where c.id = p_message and not c.gone
$$;
create or replace function public.my_parties() returns jsonb
language sql security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'unread', (select count(*) from public.party_messages c where c.party_id = p.id and c.kind = 'say' and not c.gone and c.user_id <> m.user_id and c.created_at > m.read_at), 'members', (select count(*) from public.party_members x where x.party_id = p.id),
    'week', (select count(*) from public.attempts a join public.party_members x on x.user_id = a.user_id and x.party_id = p.id where a.day > (now() at time zone 'Africa/Cairo')::date - 7)) order by m.joined_at), '[]')
  from public.party_members m join public.parties p on p.id = m.party_id where m.user_id = private.me()
$$;
create or replace function public.my_news() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := private.me(); v_year int := private.year_for(v_me); v_seen timestamptz; v_joined timestamptz;
begin
  select coalesce(news_seen_at, '-infinity'), created_at into v_seen, v_joined from public.profiles where id = v_me;
  return (select jsonb_build_object('fresh', count(*) filter (where x.at > v_seen), 'items', coalesce(jsonb_agg(to_jsonb(x) || jsonb_build_object('fresh', x.at > v_seen) order by x.at desc), '[]')) from (
    select * from (
      (select 'n' || n.id as id, n.kind, n.title, n.body, n.url, n.created_at as at from public.notices n where n.user_id = v_me order by n.created_at desc limit 30)
      union all
      (select 'n' || n.id, n.kind, n.title, n.body, n.url, n.created_at from public.notices n
        where n.user_id is null and private.in_year(n.year, v_year) and n.created_at > v_joined - interval '7 days' order by n.created_at desc limit 30)
      union all
      select 'p' || p.id, 'party', p.name, case when count(*) = 1 then '1 new message' else count(*) || ' new messages' end, '/parties/' || p.id, max(c.created_at)
      from public.party_members m join public.parties p on p.id = m.party_id
      join public.party_messages c on c.party_id = p.id and c.user_id <> v_me and c.kind = 'say' and not c.gone and c.created_at > m.read_at
      where m.user_id = v_me group by p.id) a
    order by at desc limit 30) x);
end $$;
create or replace function public.owner_parties() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_owner() then raise exception 'Owners only' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(x order by coalesce(x.last_message, x.created) desc, x.id), '[]') from (
    select p.id, p.name, p.created_at as created, p.owner_id as owner,
      (select count(*) from public.party_messages m where m.party_id = p.id and m.kind = 'say' and not m.gone) as messages,
      (select max(m.created_at) from public.party_messages m where m.party_id = p.id and m.kind = 'say' and not m.gone) as last_message,
      (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'name', coalesce(nullif(u.full_name, ''), u.email), 'email', u.email, 'joined', pm.joined_at,
          'last_seen', u.last_seen_at, 'online', private.is_online(u.last_seen_at)) order by u.id <> p.owner_id, pm.joined_at), '[]')
        from public.party_members pm join public.profiles u on u.id = pm.user_id where pm.party_id = p.id) as members
    from public.parties p) x);
end $$;

-- ---------------------------------------------------------------- email about party messages

alter table public.profiles add column if not exists tell_email boolean not null default true;
grant update (tell_email) on public.profiles to authenticated;
alter table public.party_members add column if not exists mailed_at timestamptz;

-- Who gets an email about this message, and remembers that they did. Only people who are away and have no phone notifications.
-- One per party until they have read it, one in six hours for a person, and 300 a day for the whole site (Gmail stops at 500).
create or replace function public.server_message_emails(p_message bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_room int; v_out jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('cusp party emails'));
  v_room := 300 - (select count(*) from public.party_members where mailed_at > now() - interval '1 day');
  with who as (
    select m.party_id, m.user_id, p.email from public.party_messages c join public.party_members m on m.party_id = c.party_id and m.user_id <> c.user_id join public.profiles p on p.id = m.user_id
    where c.id = p_message and c.kind = 'say' and not c.gone and c.created_at > m.read_at and p.tell_email and p.active and (p.banned_until is null or p.banned_until <= now())
      and (p.last_seen_at is null or p.last_seen_at < now() - interval '15 minutes')
      and (m.mailed_at is null or m.mailed_at < m.read_at)
      and not exists (select 1 from public.party_members o where o.user_id = m.user_id and o.mailed_at > now() - interval '6 hours')
      and not exists (select 1 from public.devices d where d.user_id = m.user_id)
    limit greatest(v_room, 0)
  ), noted as (update public.party_members m set mailed_at = clock_timestamp() from who w where m.party_id = w.party_id and m.user_id = w.user_id)
  select coalesce(jsonb_agg(jsonb_build_object('user', user_id, 'email', email)), '[]') into v_out from who;
  return v_out;
end $$;
create or replace function public.server_quiet(p_user uuid) returns void
language sql security definer set search_path = '' as $$ update public.profiles set tell_email = false where id = p_user $$;

revoke execute on function private.pick_nickname(), private.on_new_profile_nickname(), private.board_name(public.profiles) from public, anon, authenticated;
revoke execute on function public.new_nickname(), public.board_ask() from public, anon;
grant execute on function public.new_nickname(), public.board_ask() to authenticated;
revoke execute on function public.server_party_joined(uuid, uuid), public.server_message_emails(bigint), public.server_quiet(uuid) from public, anon, authenticated;
grant execute on function public.server_party_joined(uuid, uuid), public.server_message_emails(bigint), public.server_quiet(uuid) to service_role;
notify pgrst, 'reload schema';
