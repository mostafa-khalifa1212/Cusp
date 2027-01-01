-- Badges are kept once won (with eight secret ones), and everyone has a list of news: announcements, party messages, checked reports and badges.
-- Needs 0003, 0005 and 0006. Safe to run more than once.

-- ---------------------------------------------------------------- news

create table if not exists public.notices (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles on delete cascade, -- null: for everyone, or for one year
  year int check (year between 1 and 5),
  kind text not null check (kind in ('news', 'report', 'badge')),
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 300),
  url text check (url is null or (char_length(url) <= 200 and url ~ '^(/[^/\\]|/$|#)')),
  created_at timestamptz not null default now()
);
create index if not exists notices_user on public.notices (user_id, created_at desc);
create index if not exists notices_all on public.notices (created_at desc) where user_id is null;
alter table public.notices enable row level security;
revoke all on public.notices from anon, authenticated;
alter table public.profiles add column if not exists news_seen_at timestamptz;

-- The newest 30 things, and how many are new since this person last opened the list.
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
      join public.party_messages c on c.party_id = p.id and c.user_id <> v_me and not c.gone and c.created_at > m.read_at
      where m.user_id = v_me group by p.id) a
    order by at desc limit 30) x);
end $$;
create or replace function public.news_seen() returns void
language sql security definer set search_path = '' as $$ update public.profiles set news_seen_at = clock_timestamp() where id = private.me() $$;

-- An admin writes to everyone, or to one year. It stays in the list; phones are told separately.
create or replace function public.announce(p_title text, p_body text, p_url text, p_year int default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  insert into public.notices (year, kind, title, body, url) values (p_year, 'news', btrim(p_title), btrim(coalesce(p_body, '')), p_url);
  delete from public.notices where created_at < now() - interval '120 days';
end $$;
create or replace function public.unannounce(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  delete from public.notices where id = p_id and user_id is null;
end $$;

-- Whoever reported a question hears when an admin has dealt with it.
create or replace function private.on_report_done() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notices (user_id, kind, title, body)
  select new.user_id, 'report', 'Your report was checked', 'Thank you. It was about: ' || left(regexp_replace(q.stem, '\s+', ' ', 'g'), 120) || case when char_length(q.stem) > 120 then '…' else '' end
  from public.questions q where q.id = new.question_id;
  return null;
end $$;
drop trigger if exists cusp_report_done on public.reports;
create trigger cusp_report_done after update of resolved on public.reports for each row when (new.resolved and not old.resolved) execute function private.on_report_done();

-- ---------------------------------------------------------------- badges

create table if not exists public.user_badges (
  user_id uuid not null references public.profiles on delete cascade,
  badge text not null,
  won_at timestamptz not null default now(),
  seen boolean not null default false,
  primary key (user_id, badge)
);
alter table public.user_badges enable row level security;
revoke all on public.user_badges from anon, authenticated;

-- Every badge, and how far someone is. The artwork is public/badges/<id>.svg. `how` of a secret one is shown only after it is won.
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
      (28, 'party', 'Party of five', 'Be in a study party with five people', (select coalesce(max(c.n), 0)::int from public.party_members m cross join lateral (select count(*) as n from public.party_members o where o.party_id = m.party_id) c where m.user_id = p_user), 5, 'Better with friends')) s;
end $$;

-- Saves what was won since the last look, tells about it in the news, and returns the whole list.
create or replace function public.my_badges() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.me(); v_list jsonb; v_names text[];
begin
  select jsonb_agg(to_jsonb(b) order by b.pos) into v_list from private.badge_list(v_me) b;
  with won as (insert into public.user_badges (user_id, badge) select v_me, b ->> 'id' from jsonb_array_elements(v_list) b where (b ->> 'have')::int >= (b ->> 'need')::int on conflict do nothing returning badge)
  select array_agg(b ->> 'name' order by (b ->> 'pos')::int) into v_names from won join jsonb_array_elements(v_list) b on b ->> 'id' = won.badge;
  if v_names is not null then
    insert into public.notices (user_id, kind, title, body, url) values (v_me, 'badge',
      case when cardinality(v_names) = 1 then 'You won a badge: ' || v_names[1] else 'You won ' || cardinality(v_names) || ' badges' end,
      case when cardinality(v_names) = 1 then 'Stick it on your screen.' else left(array_to_string(v_names, ', '), 300) end, '#badges');
  end if;
  return (select jsonb_agg(case
      when b ->> 'hint' is not null and u.badge is null then jsonb_build_object('id', 'secret-' || (b ->> 'pos'), 'name', 'Secret', 'how', b ->> 'hint', 'have', 0, 'need', 1, 'won', false, 'fresh', false, 'secret', true)
      else jsonb_build_object('id', b ->> 'id', 'name', b ->> 'name', 'how', b ->> 'how', 'have', b -> 'have', 'need', b -> 'need', 'won', u.badge is not null, 'fresh', u.badge is not null and not u.seen, 'secret', b ->> 'hint' is not null) end order by (b ->> 'pos')::int)
    from jsonb_array_elements(v_list) b left join public.user_badges u on u.user_id = v_me and u.badge = b ->> 'id');
end $$;
create or replace function public.badges_seen() returns void
language sql security definer set search_path = '' as $$ update public.user_badges set seen = true where user_id = private.me() and not seen $$;

revoke execute on function private.badge_list(uuid), private.on_report_done() from public, anon, authenticated;
revoke execute on function public.my_news(), public.news_seen(), public.announce(text, text, text, int), public.unannounce(bigint), public.my_badges(), public.badges_seen() from public, anon;
grant execute on function public.my_news(), public.news_seen(), public.announce(text, text, text, int), public.unannounce(bigint), public.my_badges(), public.badges_seen() to authenticated;
notify pgrst, 'reload schema';
