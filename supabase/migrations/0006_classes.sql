-- Every student belongs to a class, named after the year it graduates. Each class sees the subjects of the year it is in now.
-- Safe to run more than once. If you ever run 0003 again, run this file again after it.

alter table public.profiles add column if not exists class_of int check (class_of between 2020 and 2100);
-- The year they last said they are in. When September moves them on, Home asks once whether they passed or repeat the year.
alter table public.profiles add column if not exists class_checked int check (class_checked between 1 and 5);
grant update (class_of, class_checked) on public.profiles to authenticated;

-- Everything so far was second year. A subject without a year is for everyone.
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'subjects' and column_name = 'year') then
    alter table public.subjects add column year int check (year between 1 and 5);
    update public.subjects set year = 2;
    insert into public.subjects (name, position, year) values
      ('General biochemistry', 1, 1), ('General physiology', 2, 1), ('General anatomy', 3, 1), ('General histology', 4, 1), ('Dental terminology & English', 5, 1)
    on conflict (name) do update set year = 1;
  end if;
end $$;

-- The year a class is in on a day. A new one begins on 1 September: the class of 2030 is in year 2 until then, and in year 3 from 1 September 2027.
create or replace function private.study_year(p_class int, p_day date) returns int
language sql immutable set search_path = '' as $$
  select extract(year from p_day)::int - case when extract(month from p_day) < 9 then 1 else 0 end + 6 - p_class
$$;
-- Null means no limit: no class chosen yet, or already graduated.
create or replace function private.year_for(p_user uuid) returns int
language sql stable security definer set search_path = '' as $$
  select y from public.profiles p cross join lateral private.study_year(p.class_of, (now() at time zone 'Africa/Cairo')::date) y where p.id = p_user and y between 1 and 5
$$;
create or replace function private.in_year(p_subject int, p_student int) returns boolean
language sql immutable set search_path = '' as $$ select p_subject is null or p_student is null or p_subject = p_student $$;

-- As before, but "all mixed" and reviews stay inside your year. A subject chosen by name always works.
create or replace function private.pool(p_user uuid, p_subject uuid, p_topics uuid[], p_filter text) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select q.id from public.questions q join public.subjects s on s.id = q.subject_id and s.visible
  where q.status = 'published'
    and (q.subject_id = p_subject or p_subject is null and private.in_year(s.year, (select private.year_for(p_user))))
    and (coalesce(cardinality(p_topics), 0) = 0 or q.topic_id = any (p_topics))
    and case p_filter
      when 'new' then not exists (select 1 from public.attempts a where a.user_id = p_user and a.question_id = q.id)
      when 'wrong' then (select a.is_correct from public.attempts a where a.user_id = p_user and a.question_id = q.id and a.is_correct is not null order by a.created_at desc limit 1) is false
      when 'due' then q.id in (select private.due(p_user))
      when 'flagged' then exists (select 1 from public.flags f where f.user_id = p_user and f.question_id = q.id)
      else true end
$$;

-- As before, with only the subjects of your year in the lists. The totals still count everything you ever solved.
create or replace function private.stats(v_me uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_year int := private.year_for(v_me); v_today date := (now() at time zone 'Africa/Cairo')::date; st record; r jsonb;
begin
  select * into st from private.streak(v_me);
  select jsonb_build_object(
    'today', v_today, 'due', (select count(*) from private.pool(v_me, null, null, 'due')), 'goal', (select daily_goal from public.app_settings),
    'streak', st.current, 'best_streak', st.best,
    'solved', count(*), 'solved_today', count(*) filter (where day = v_today),
    'solved_week', count(*) filter (where day > v_today - 7),
    'graded', count(is_correct), 'correct', coalesce(round(sum(score), 1), 0),
    'avg_ms', round(avg(time_ms) filter (where is_correct is not null)), 'total_ms', coalesce(sum(time_ms), 0),
    'graded_week', count(is_correct) filter (where day > v_today - 7), 'correct_week', coalesce(round(sum(score) filter (where day > v_today - 7), 1), 0),
    'avg_ms_week', round(avg(time_ms) filter (where is_correct is not null and day > v_today - 7)))
  into r from public.attempts where user_id = v_me;
  return r || jsonb_build_object(
    'days', (select coalesce(jsonb_agg(d order by d.day), '[]') from (
      select day, count(*) as n, count(is_correct) as graded, coalesce(round(sum(score), 1), 0) as correct, round(avg(time_ms) filter (where is_correct is not null)) as avg_ms
      from public.attempts where user_id = v_me and day > v_today - 182 group by day) d),
    'subjects', (select coalesce(jsonb_agg(x order by x.position, x.name), '[]') from (
      select s.id, s.name, s.position,
        (select count(*) from public.questions q where q.subject_id = s.id and q.status = 'published') as total,
        count(distinct a.question_id) filter (where q.status = 'published') as done, count(a.id) as solved,
        count(a.is_correct) as graded, coalesce(round(sum(a.score), 1), 0) as correct,
        round(avg(a.time_ms) filter (where a.is_correct is not null)) as avg_ms
      from public.subjects s left join public.questions q on q.subject_id = s.id
      left join public.attempts a on a.question_id = q.id and a.user_id = v_me
      where s.visible and private.in_year(s.year, v_year) group by s.id) x),
    'topics', (select coalesce(jsonb_agg(x order by x.correct::numeric / x.graded, x.graded desc), '[]') from (
      select t.id, t.name, s.name as subject, s.id as subject_id, count(a.is_correct) as graded, coalesce(round(sum(a.score), 1), 0) as correct
      from public.attempts a join public.questions q on q.id = a.question_id join public.topics t on t.id = q.topic_id join public.subjects s on s.id = t.subject_id
      where a.user_id = v_me and s.visible and private.in_year(s.year, v_year) group by t.id, s.id having count(a.is_correct) > 0) x),
    'sessions', (select coalesce(jsonb_agg(x order by x.started_at desc), '[]') from (
      select s.id, s.mode, s.started_at, s.finished_at, (select name from public.subjects where id = s.subject_id) as subject,
        (select count(*) from public.session_questions sq where sq.session_id = s.id) as total,
        (select count(*) from public.session_questions sq join public.questions q on q.id = sq.question_id left join public.attempts z on z.session_id = sq.session_id and z.question_id = q.id where sq.session_id = s.id and (q.type = 'mcq' or z.is_correct is not null)) as mcqs,
        count(a.id) as answered, coalesce(round(sum(a.score), 1), 0) as correct
      from public.sessions s left join public.attempts a on a.session_id = s.id
      where s.user_id = v_me group by s.id order by s.started_at desc limit 10) x));
end $$;

-- Who hears about a new lecture: everyone, or only one year.
drop function if exists public.server_lecture_fans();
create or replace function public.server_lecture_fans(p_year int default null) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct p.id), '{}') from public.profiles p join public.devices d on d.user_id = p.id
  where p.active and p.tell_lectures and private.in_year(p_year, private.year_for(p.id))
$$;

revoke execute on function private.study_year(int, date), private.year_for(uuid), private.in_year(int, int), private.pool(uuid, uuid, uuid[], text), private.stats(uuid) from public, anon, authenticated;
revoke execute on function public.server_lecture_fans(int) from public, anon, authenticated;
grant execute on function public.server_lecture_fans(int) to service_role;
notify pgrst, 'reload schema';
