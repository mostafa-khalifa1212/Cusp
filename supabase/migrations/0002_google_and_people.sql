-- Google sign-in for everyone, who is online, and statistics about people for admins.
-- Safe to run more than once.

-- To close Google sign-ups again: update public.app_settings set google_open = false;
-- People who already joined stay. Admins on the access list can always use Google.
alter table public.app_settings add column if not exists google_open boolean not null default true;

create or replace function private.on_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(new.email));
  v_provider text := new.raw_app_meta_data ->> 'provider';
  v_role public.app_role;
  v_set public.app_settings;
begin
  select * into v_set from public.app_settings;
  select role into v_role from public.access_list where email = v_email;
  if (v_role is not null and v_provider in ('azure', 'google'))
     or (v_provider = 'google' and v_set.google_open)
     or (v_provider = 'azure' and split_part(v_email, '@', 2) = v_set.allowed_domain) then
    insert into public.profiles (id, email, full_name, role)
    values (new.id, v_email,
      left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(v_email, '@', 1)), 80),
      coalesce(v_role, 'student'));
    return new;
  end if;
  raise exception 'cusp_not_allowed';
end $$;

-- Someone who stops being an admin becomes an ordinary student, if they could have joined as one.
create or replace function private.on_access_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    update public.profiles set role = 'student',
      active = (select s.google_open or split_part(old.email, '@', 2) = s.allowed_domain from public.app_settings s)
    where email = old.email;
  else
    update public.profiles set role = new.role, active = true where email = new.email;
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------- who is online

do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'last_seen_at') then
    alter table public.profiles add column last_seen_at timestamptz;
    update public.profiles p set last_seen_at = greatest(u.last_sign_in_at, (select max(a.created_at) from public.attempts a where a.user_id = p.id))
    from auth.users u where u.id = p.id;
  end if;
end $$;

-- Open pages call this once a minute.
create or replace function public.seen() returns void
language sql security definer set search_path = '' as $$
  update public.profiles set last_seen_at = now()
  where id = (select auth.uid()) and active and (last_seen_at is null or last_seen_at < now() - interval '30 seconds')
$$;

create or replace function private.is_online(p_seen timestamptz) returns boolean
language sql stable set search_path = '' as $$ select coalesce(p_seen > now() - interval '150 seconds', false) $$;

-- ---------------------------------------------------------------- statistics of one person

-- The body of my_stats, for any person. Only the two functions below may call it.
create or replace function private.stats(v_me uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_today date := (now() at time zone 'Africa/Cairo')::date; st record; r jsonb;
begin
  select * into st from private.streak(v_me);
  select jsonb_build_object(
    'today', v_today, 'goal', (select daily_goal from public.app_settings),
    'streak', st.current, 'best_streak', st.best,
    'solved', count(*), 'solved_today', count(*) filter (where day = v_today),
    'solved_week', count(*) filter (where day > v_today - 7),
    'graded', count(is_correct), 'correct', count(*) filter (where is_correct),
    'avg_ms', round(avg(time_ms) filter (where is_correct is not null)), 'total_ms', coalesce(sum(time_ms), 0),
    'graded_week', count(is_correct) filter (where day > v_today - 7), 'correct_week', count(*) filter (where is_correct and day > v_today - 7),
    'avg_ms_week', round(avg(time_ms) filter (where is_correct is not null and day > v_today - 7)))
  into r from public.attempts where user_id = v_me;
  return r || jsonb_build_object(
    'days', (select coalesce(jsonb_agg(d order by d.day), '[]') from (
      select day, count(*) as n, count(is_correct) as graded, count(*) filter (where is_correct) as correct, round(avg(time_ms) filter (where is_correct is not null)) as avg_ms
      from public.attempts where user_id = v_me and day > v_today - 182 group by day) d),
    'subjects', (select coalesce(jsonb_agg(x order by x.position, x.name), '[]') from (
      select s.id, s.name, s.position,
        (select count(*) from public.questions q where q.subject_id = s.id and q.status = 'published') as total,
        count(distinct a.question_id) filter (where q.status = 'published') as done, count(a.id) as solved,
        count(a.is_correct) as graded, count(*) filter (where a.is_correct) as correct,
        round(avg(a.time_ms) filter (where a.is_correct is not null)) as avg_ms
      from public.subjects s left join public.questions q on q.subject_id = s.id
      left join public.attempts a on a.question_id = q.id and a.user_id = v_me
      where s.visible group by s.id) x),
    'topics', (select coalesce(jsonb_agg(x order by x.correct::numeric / x.graded, x.graded desc), '[]') from (
      select t.id, t.name, s.name as subject, s.id as subject_id, count(a.is_correct) as graded, count(*) filter (where a.is_correct) as correct
      from public.attempts a join public.questions q on q.id = a.question_id join public.topics t on t.id = q.topic_id join public.subjects s on s.id = t.subject_id
      where a.user_id = v_me and s.visible group by t.id, s.id having count(a.is_correct) >= 5) x),
    'sessions', (select coalesce(jsonb_agg(x order by x.started_at desc), '[]') from (
      select s.id, s.mode, s.started_at, s.finished_at, (select name from public.subjects where id = s.subject_id) as subject,
        (select count(*) from public.session_questions sq where sq.session_id = s.id) as total,
        (select count(*) from public.session_questions sq join public.questions q on q.id = sq.question_id where sq.session_id = s.id and q.type = 'mcq') as mcqs,
        count(a.id) as answered, count(*) filter (where a.is_correct) as correct
      from public.sessions s left join public.attempts a on a.session_id = s.id
      where s.user_id = v_me group by s.id order by s.started_at desc limit 10) x));
end $$;

create or replace function public.my_stats() returns jsonb
language plpgsql security definer set search_path = '' as $$ begin return private.stats(private.me()); end $$;

create or replace function public.admin_person(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  if not private.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  select jsonb_build_object('id', p.id, 'name', p.full_name, 'email', p.email, 'role', p.role, 'joined', p.created_at,
    'last_seen', p.last_seen_at, 'online', private.is_online(p.last_seen_at), 'providers', coalesce(u.raw_app_meta_data -> 'providers', '[]'))
  into r from public.profiles p join auth.users u on u.id = p.id where p.id = p_user;
  if r is null then return null; end if;
  return r || jsonb_build_object('stats', private.stats(p_user));
end $$;

-- ---------------------------------------------------------------- statistics of everyone

create or replace function public.admin_people(p_search text default '', p_sort text default 'seen', p_page int default 1) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_today date := (now() at time zone 'Africa/Cairo')::date; v_find text := lower(btrim(coalesce(p_search, '')));
begin
  if not private.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return (
    with found as (
      select p.* from public.profiles p where v_find = '' or strpos(lower(p.full_name), v_find) > 0 or strpos(p.email, v_find) > 0),
    totals as (
      select a.user_id, count(*) as solved, count(*) filter (where a.day > v_today - 7) as solved_week,
        count(a.is_correct) as graded, count(*) filter (where a.is_correct) as correct, sum(a.time_ms) as total_ms
      from public.attempts a join found f on f.id = a.user_id group by a.user_id),
    sorted as (
      select f.id, f.full_name as name, f.email, f.role, f.created_at as joined, f.last_seen_at as last_seen, private.is_online(f.last_seen_at) as online,
        coalesce(t.solved, 0) as solved, coalesce(t.solved_week, 0) as solved_week, coalesce(t.graded, 0) as graded, coalesce(t.correct, 0) as correct, coalesce(t.total_ms, 0) as total_ms,
        row_number() over (order by
          case p_sort when 'week' then t.solved_week when 'solved' then t.solved end desc nulls last,
          case when p_sort = 'correct' then t.correct::numeric / nullif(t.graded, 0) end desc nulls last,
          case when p_sort = 'joined' then f.created_at else f.last_seen_at end desc nulls last, f.id) as n
      from found f left join totals t on t.user_id = f.id),
    page as (select s.* from sorted s where s.n > 50 * (greatest(p_page, 1) - 1) order by s.n limit 50)
    select jsonb_build_object('count', (select count(*) from found),
      'people', (select coalesce(jsonb_agg(to_jsonb(g) || jsonb_build_object('streak', (private.streak(g.id)).current) order by g.n), '[]') from page g)));
end $$;

create or replace function public.admin_activity() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_today date := (now() at time zone 'Africa/Cairo')::date;
begin
  if not private.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return (select jsonb_build_object(
      'solved', count(*), 'solved_today', count(*) filter (where day = v_today), 'active_today', count(distinct user_id) filter (where day = v_today),
      'graded', count(is_correct), 'correct', count(*) filter (where is_correct),
      'avg_ms', round(avg(time_ms) filter (where is_correct is not null)), 'total_ms', coalesce(sum(time_ms), 0)) from public.attempts)
    || jsonb_build_object(
      'joined_week', (select count(*) from public.profiles where created_at > now() - interval '7 days'),
      'online_count', (select count(*) from public.profiles where private.is_online(last_seen_at)),
      'online', (select coalesce(jsonb_agg(x order by x.last_seen desc), '[]') from (
        select p.id, p.full_name as name, p.email, p.last_seen_at as last_seen,
          (select jsonb_build_object('mode', s.mode, 'subject', (select name from public.subjects where id = s.subject_id))
           from public.sessions s where s.user_id = p.id and s.finished_at is null and s.id = (
             select a.session_id from public.attempts a where a.user_id = p.id and a.created_at > now() - interval '10 minutes' order by a.created_at desc limit 1)) as solving
        from public.profiles p where private.is_online(p.last_seen_at) order by p.last_seen_at desc limit 30) x),
      'days', (select jsonb_agg(jsonb_build_object('day', d::date, 'n', coalesce(c.n, 0), 'people', coalesce(c.people, 0)) order by d)
        from generate_series(v_today - 13, v_today, interval '1 day') d
        left join (select day, count(*) as n, count(distinct user_id) as people from public.attempts where day > v_today - 14 group by day) c on c.day = d::date),
      'subjects', (select coalesce(jsonb_agg(x order by x.position, x.name), '[]') from (
        select s.id, s.name, s.position, count(a.id) as solved, count(a.is_correct) as graded, count(*) filter (where a.is_correct) as correct,
          round(avg(a.time_ms) filter (where a.is_correct is not null)) as avg_ms
        from public.subjects s left join public.questions q on q.subject_id = s.id left join public.attempts a on a.question_id = q.id group by s.id) x));
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_active(), private.is_admin(), private.is_owner() to authenticated;
revoke execute on function public.seen(), public.my_stats(), public.admin_person(uuid), public.admin_people(text, text, int), public.admin_activity() from public, anon;
grant execute on function public.seen(), public.my_stats(), public.admin_person(uuid), public.admin_people(text, text, int), public.admin_activity() to authenticated;
