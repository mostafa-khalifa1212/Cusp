-- The weekly board: who answered the most questions correctly since Saturday. The top three are kept, and win a secret badge.
-- Needs 0008. Safe to run more than once. If you ever run 0008 again, run this file again after it.

alter table public.profiles add column if not exists show_name boolean not null default true; -- off: "A student" on the board
grant update (show_name) on public.profiles to authenticated;
create index if not exists attempts_day on public.attempts (day) include (user_id);

create table if not exists public.board_places (
  week date not null, -- its Saturday
  place int not null check (place between 1 and 3),
  user_id uuid not null references public.profiles on delete cascade,
  correct int not null, answered int not null,
  primary key (week, place)
);
create index if not exists board_places_user on public.board_places (user_id);
alter table public.board_places enable row level security;
revoke all on public.board_places from anon, authenticated;

create or replace function private.week_of(p_day date) returns date
language sql immutable set search_path = '' as $$ select p_day - ((extract(dow from p_day)::int + 1) % 7) $$;
-- The first week that counts: nobody finds their name on a board they were not told about.
insert into public.server_state values ('board_from', to_jsonb(greatest(date '2027-01-02', private.week_of((now() at time zone 'Africa/Cairo')::date))::text)) on conflict (key) do nothing;

-- One week, best first. A question counts once, by the first answer of that week, so repeating it after seeing the answer adds nothing.
-- Only multiple choice: written answers are marked by the students themselves. Admins are left out, because they can read the answers.
create or replace function private.week_rank(p_week date) returns table (place int, user_id uuid, correct int, answered int)
language sql stable security definer set search_path = '' as $$
  with first as (
    select distinct on (a.user_id, a.question_id) a.user_id, a.is_correct, a.created_at
    from public.attempts a where a.day >= p_week and a.day < p_week + 7 and a.option_id is not null and a.is_correct is not null order by a.user_id, a.question_id, a.created_at
  ), sums as (
    select f.user_id, count(*) filter (where f.is_correct)::int as correct, count(*)::int as answered, max(f.created_at) filter (where f.is_correct) as at from first f group by f.user_id)
  -- equal: the better share of right answers, then whoever got there first
  select row_number() over (order by s.correct desc, s.answered, s.at, s.user_id)::int, s.user_id, s.correct, s.answered
  from sums s join public.profiles p on p.id = s.user_id and p.active and p.role = 'student' and (p.banned_until is null or p.banned_until <= now()) where s.correct > 0
$$;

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
      'top', (select coalesce(jsonb_agg(jsonb_build_object('place', r.place, 'name', case when p.show_name then p.full_name end, 'correct', r.correct, 'answered', r.answered, 'me', r.user_id = v_me) order by r.place), '[]') from r join public.profiles p on p.id = r.user_id where r.place <= 3),
      'me', (select jsonb_build_object('place', place, 'correct', correct, 'answered', answered) from me),
      'above', (select r.correct from r join me on r.place = me.place - 1),
      'last', (select coalesce(jsonb_agg(jsonb_build_object('place', b.place, 'name', case when p.show_name then p.full_name end, 'correct', b.correct, 'me', b.user_id = v_me) order by b.place), '[]') from public.board_places b join public.profiles p on p.id = b.user_id where b.week = v_last)));
end $$;

-- As in 0008, and one more secret badge.
create or replace function private.badge_list(p_user uuid) returns table (pos int, id text, name text, how text, have int, need int, hint text)
language plpgsql stable security definer set search_path = '' as $$
declare v_solved int; v_best int := (private.streak(p_user)).best; v_day int; v_sharp boolean; v_done int; v_total int; v_row int; v_year int := private.year_for(p_user); v_night int; v_dawn int; v_eve int;
begin
  select count(*), count(*) filter (where extract(hour from a.created_at at time zone 'Africa/Cairo') < 4), count(*) filter (where extract(hour from a.created_at at time zone 'Africa/Cairo') in (4, 5, 6))
    into v_solved, v_night, v_dawn from public.attempts a where a.user_id = p_user;
  select coalesce(max(d.n), 0), coalesce(bool_or(d.g >= 20 and d.c >= 0.9 * d.g), false) into v_day, v_sharp
    from (select count(*) as n, count(a.is_correct) as g, coalesce(sum(a.score), 0) as c from public.attempts a where a.user_id = p_user group by a.day) d;
  -- the subject that is nearest to finished
  select x.done, x.total into v_done, v_total from (
    select count(distinct a.question_id)::int as done, (select count(*)::int from public.questions z where z.subject_id = q.subject_id and z.status = 'published') as total
    from public.attempts a join public.questions q on q.id = a.question_id and q.status = 'published' where a.user_id = p_user group by q.subject_id) x order by x.done::numeric / x.total desc, x.total desc limit 1;
  select coalesce(max(r.n), 0) into v_row from (
    select count(*)::int as n from (select a.is_correct, count(*) filter (where not a.is_correct) over (order by a.created_at, a.id) as g from public.attempts a where a.user_id = p_user and a.is_correct is not null) o
    where o.is_correct group by o.g) r;
  select coalesce(max(e.n), 0) into v_eve from (
    select count(*)::int as n from public.events v join public.attempts a on a.user_id = p_user and a.day = v.day - 1 join public.questions q on q.id = a.question_id and q.subject_id = v.subject_id
    where v.kind = 'exam' group by v.id) e;
  return query
    select t.*, null::text from (values
      (1, 'first', 'First question', 'Solve your first question', v_solved, 1),
      (2, 'streak-3', '3 days', 'Reach a 3 day streak', v_best, 3), (3, 'streak-7', '7 days', 'Reach a 7 day streak', v_best, 7), (4, 'streak-12', '12 days', 'Reach a 12 day streak', v_best, 12),
      (5, 'streak-30', '30 days', 'Reach a 30 day streak', v_best, 30), (6, 'streak-100', '100 days', 'Reach a 100 day streak', v_best, 100),
      (7, 'solved-100', '100 solved', 'Solve 100 questions', v_solved, 100), (8, 'solved-500', '500 solved', 'Solve 500 questions', v_solved, 500), (9, 'solved-1000', '1000 solved', 'Solve 1000 questions', v_solved, 1000),
      (10, 'big-day', 'Big day', 'Solve 50 questions in one day', v_day, 50), (11, 'sharp', 'Sharp day', 'Get 90% right on a day with 20 or more', v_sharp::int, 1),
      (12, 'summit', 'Summit', 'Solve every question in a subject', coalesce(v_done, 0), coalesce(v_total, 1))) t
    union all select * from (values
      (21, 'night-owl', 'Night owl', 'Solve 10 questions between midnight and 4 am', v_night, 10, 'For people who should be asleep'),
      (22, 'early-bird', 'Early bird', 'Solve 10 questions between 4 and 7 am', v_dawn, 10, 'Before the first lecture, before breakfast'),
      (23, 'flawless', 'Flawless', 'Get everything right in an exam of 20 or more', (exists (
        select 1 from public.sessions s where s.user_id = p_user and s.mode = 'exam' and s.finished_at is not null
          and (select count(*) >= 20 and bool_and(a.is_correct is true) from public.session_questions q left join public.attempts a on a.session_id = q.session_id and a.question_id = q.question_id where q.session_id = s.id)))::int, 1, 'A long exam, and nothing to correct'),
      (24, 'on-fire', 'On fire', 'Get 20 right in a row', v_row, 20, 'Do not miss'),
      (25, 'comeback', 'Comeback', 'Come back after a week away', (exists (
        select 1 from (select a.day - lag(a.day) over (order by a.day) as gap from public.attempts a where a.user_id = p_user group by a.day) g where g.gap > 7))::int, 1, 'It is never too late to return'),
      (26, 'eagle-eye', 'Eagle eye', 'Report a question and have it checked', (exists (select 1 from public.reports r where r.user_id = p_user and r.resolved))::int, 1, 'Nobody is perfect, not even Cusp'),
      (27, 'exam-eve', 'Exam eve', 'Solve 30 questions in a subject the day before its exam', v_eve, 30, 'The last day is a long one'),
      (28, 'party', 'Party of five', 'Be in a study party with five people', (select coalesce(max(c.n), 0)::int from public.party_members m cross join lateral (select count(*) as n from public.party_members o where o.party_id = m.party_id) c where m.user_id = p_user), 5, 'Better with friends'),
      (29, 'podium', 'Podium', 'Finish a week in the top 3', (exists (select 1 from public.board_places b where b.user_id = p_user))::int, 1, 'There is only room for three')) s;
end $$;

revoke execute on function private.week_of(date), private.week_rank(date), private.badge_list(uuid) from public, anon, authenticated;
revoke execute on function public.week_board() from public, anon;
grant execute on function public.week_board() to authenticated;
notify pgrst, 'reload schema';
