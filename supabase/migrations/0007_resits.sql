-- Someone who repeats a year, or sits a summer re-exam, is examined only in the subjects they failed. Cusp then shows only those.
-- Needs 0006. Safe to run more than once. If you ever run 0003 or 0006 again, run this file again after it.

alter table public.profiles add column if not exists only_subjects uuid[] check (cardinality(only_subjects) between 1 and 30);
grant update (only_subjects) on public.profiles to authenticated;

-- The chosen subjects, or null for the whole year. A choice made for one year ends when the class moves up, or if none of its subjects is left.
create or replace function private.focus(p_user uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select array_agg(s.id) from public.profiles p join public.subjects s on s.id = any (p.only_subjects) and s.visible and s.year = p.class_checked
  where p.id = p_user and p.class_checked = private.year_for(p.id)
$$;
-- Subjects for every year always stay.
create or replace function private.in_focus(p_subject uuid, p_year int, p_focus uuid[]) returns boolean
language sql immutable set search_path = '' as $$ select p_focus is null or p_year is null or p_subject = any (p_focus) $$;

-- As in 0006, and only the subjects someone still has to pass.
create or replace function private.pool(p_user uuid, p_subject uuid, p_topics uuid[], p_filter text) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select q.id from public.questions q join public.subjects s on s.id = q.subject_id and s.visible
  where q.status = 'published'
    and (q.subject_id = p_subject or p_subject is null and private.in_year(s.year, (select private.year_for(p_user))) and private.in_focus(s.id, s.year, (select private.focus(p_user))))
    and (coalesce(cardinality(p_topics), 0) = 0 or q.topic_id = any (p_topics))
    and case p_filter
      when 'new' then not exists (select 1 from public.attempts a where a.user_id = p_user and a.question_id = q.id)
      when 'wrong' then (select a.is_correct from public.attempts a where a.user_id = p_user and a.question_id = q.id and a.is_correct is not null order by a.created_at desc limit 1) is false
      when 'due' then q.id in (select private.due(p_user))
      when 'flagged' then exists (select 1 from public.flags f where f.user_id = p_user and f.question_id = q.id)
      else true end
$$;

create or replace function private.stats(v_me uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_year int := private.year_for(v_me); v_focus uuid[] := private.focus(v_me); v_today date := (now() at time zone 'Africa/Cairo')::date; st record; r jsonb;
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
      where s.visible and private.in_year(s.year, v_year) and private.in_focus(s.id, s.year, v_focus) group by s.id) x),
    'topics', (select coalesce(jsonb_agg(x order by x.correct::numeric / x.graded, x.graded desc), '[]') from (
      select t.id, t.name, s.name as subject, s.id as subject_id, count(a.is_correct) as graded, coalesce(round(sum(a.score), 1), 0) as correct
      from public.attempts a join public.questions q on q.id = a.question_id join public.topics t on t.id = q.topic_id join public.subjects s on s.id = t.subject_id
      where a.user_id = v_me and s.visible and private.in_year(s.year, v_year) and private.in_focus(s.id, s.year, v_focus) group by t.id, s.id having count(a.is_correct) > 0) x),
    'sessions', (select coalesce(jsonb_agg(x order by x.started_at desc), '[]') from (
      select s.id, s.mode, s.started_at, s.finished_at, (select name from public.subjects where id = s.subject_id) as subject,
        (select count(*) from public.session_questions sq where sq.session_id = s.id) as total,
        (select count(*) from public.session_questions sq join public.questions q on q.id = sq.question_id left join public.attempts z on z.session_id = sq.session_id and z.question_id = q.id where sq.session_id = s.id and (q.type = 'mcq' or z.is_correct is not null)) as mcqs,
        count(a.id) as answered, coalesce(round(sum(a.score), 1), 0) as correct
      from public.sessions s left join public.attempts a on a.session_id = s.id
      where s.user_id = v_me group by s.id order by s.started_at desc limit 10) x));
end $$;

revoke execute on function private.focus(uuid), private.in_focus(uuid, int, uuid[]), private.pool(uuid, uuid, uuid[], text), private.stats(uuid) from public, anon, authenticated;
notify pgrst, 'reload schema';
