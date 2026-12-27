-- Cusp: accounts, questions, practice, statistics and parties.
-- Students never read questions, answers or attempts directly. Everything they see
-- comes from the functions below, so a correct answer cannot leak before they commit.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create type public.app_role as enum ('student', 'admin', 'owner');
create type public.question_type as enum ('mcq', 'enumerate', 'compare', 'justify', 'classify');
create type public.question_status as enum ('draft', 'published', 'archived');
create type public.practice_mode as enum ('study', 'exam');

-- ---------------------------------------------------------------- tables

-- One row. The Microsoft email domain whose accounts may join.
create table public.app_settings (
  id int primary key default 1 check (id = 1),
  allowed_domain text not null check (allowed_domain = lower(allowed_domain)),
  daily_goal int not null default 10 check (daily_goal > 0)
);
insert into public.app_settings (allowed_domain) values ('dent.asu.edu.eg');

-- People with extra permissions, by email. They may also sign in with Google.
create table public.access_list (
  email text primary key check (email = lower(btrim(email)) and email like '%_@_%'),
  role public.app_role not null default 'admin' check (role <> 'student'),
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text not null unique,
  full_name text not null default '' check (char_length(full_name) <= 80),
  role public.app_role not null default 'student',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 1 and 80),
  position int not null default 0,
  visible boolean not null default true
);
insert into public.subjects (name, position) values
  ('Pharmacology', 1), ('Dental biomaterials', 2), ('Dentition', 3),
  ('General microbiology', 4), ('General pathology', 5);

create table public.topics (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  position int not null default 0,
  unique (subject_id, name),
  unique (id, subject_id)
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects on delete restrict,
  topic_id uuid,
  type public.question_type not null default 'mcq',
  status public.question_status not null default 'draft',
  stem text not null check (char_length(btrim(stem)) between 1 and 6000),
  images text[] not null default '{}' check (cardinality(images) <= 6),
  model_answer text not null default '',
  explanation text not null default '',
  created_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now(),
  foreign key (topic_id, subject_id) references public.topics (id, subject_id) on delete set null (topic_id)
);
create index on public.questions (subject_id, status);
create index on public.questions (topic_id);

create table public.options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions on delete cascade,
  position int not null,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  is_correct boolean not null default false,
  wrong_note text not null default '' check (char_length(wrong_note) <= 500)
);
create index on public.options (question_id, position);
create unique index one_correct_option on public.options (question_id) where is_correct;

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  subject_id uuid references public.subjects on delete set null,
  mode public.practice_mode not null,
  limit_s int check (limit_s between 30 and 21600),
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index on public.sessions (user_id, started_at desc);

create table public.session_questions (
  session_id uuid not null references public.sessions on delete cascade,
  question_id uuid not null references public.questions on delete cascade,
  position int not null,
  primary key (session_id, question_id)
);

create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  question_id uuid not null,
  user_id uuid not null references public.profiles on delete cascade,
  option_id uuid references public.options on delete set null,
  answer_text text not null default '' check (char_length(answer_text) <= 10000),
  is_correct boolean, -- null for written answers, and for exams still running
  time_ms int not null check (time_ms >= 0),
  day date not null default (now() at time zone 'Africa/Cairo')::date,
  created_at timestamptz not null default now(),
  unique (session_id, question_id),
  foreign key (session_id, question_id) references public.session_questions on delete cascade
);
create index on public.attempts (user_id, day);
create index on public.attempts (question_id);

create table public.flags (
  user_id uuid not null references public.profiles on delete cascade,
  question_id uuid not null references public.questions on delete cascade,
  primary key (user_id, question_id)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  note text not null check (char_length(btrim(note)) between 3 and 1000),
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.parties (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 40),
  code text not null unique,
  owner_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now()
);
create table public.party_members (
  party_id uuid not null references public.parties on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (party_id, user_id)
);
create index on public.party_members (user_id);

-- ---------------------------------------------------------------- who is asking

create function private.is_active() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where id = (select auth.uid()) and active) $$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where id = (select auth.uid()) and active and role in ('admin', 'owner')) $$;

create function private.is_owner() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where id = (select auth.uid()) and active and role = 'owner') $$;

create function private.me() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_active() then raise exception 'You need to sign in' using errcode = '42501'; end if;
  return auth.uid();
end $$;

-- Runs inside sign-up: refusing here means no account is ever created.
create function private.on_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(new.email));
  v_provider text := new.raw_app_meta_data ->> 'provider';
  v_role public.app_role;
  v_domain text := (select allowed_domain from public.app_settings);
begin
  select role into v_role from public.access_list where email = v_email;
  if (v_role is not null and v_provider in ('azure', 'google'))
     or (v_provider = 'azure' and split_part(v_email, '@', 2) = v_domain) then
    insert into public.profiles (id, email, full_name, role)
    values (new.id, v_email,
      left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(v_email, '@', 1)), 80),
      coalesce(v_role, 'student'));
    return new;
  end if;
  raise exception 'cusp_not_allowed';
end $$;
create trigger cusp_new_user after insert on auth.users for each row execute function private.on_new_user();

-- Granting or removing a permission takes effect at once for people who already joined.
create function private.on_access_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    update public.profiles set role = 'student',
      active = split_part(email, '@', 2) = (select allowed_domain from public.app_settings)
    where email = old.email;
  else
    update public.profiles set role = new.role, active = true where email = new.email;
  end if;
  return null;
end $$;
create trigger cusp_access_change after insert or update or delete on public.access_list
  for each row execute function private.on_access_change();

-- ---------------------------------------------------------------- practice

create function private.finish(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.sessions
  set finished_at = least(now(), coalesce(started_at + make_interval(secs => limit_s), now()))
  where id = p_session and finished_at is null;
  update public.attempts a set is_correct = coalesce(o.is_correct, false)
  from public.questions q, public.options o
  where a.session_id = p_session and a.is_correct is null and q.id = a.question_id and q.type = 'mcq' and o.id = a.option_id;
end $$;

create function private.question_json(p_session uuid, p_question uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', q.id, 'type', q.type, 'stem', q.stem, 'images', q.images,
    'subject', s.name, 'topic', t.name,
    'options', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'body', o.body) order by o.position), '[]') from public.options o where o.question_id = q.id),
    'flagged', exists (select 1 from public.flags f where f.user_id = se.user_id and f.question_id = q.id),
    'answer', case when a.id is not null then jsonb_build_object('option_id', a.option_id, 'text', a.answer_text, 'time_ms', a.time_ms) end,
    'reveal', case when se.finished_at is not null or (se.mode = 'study' and a.id is not null) then jsonb_build_object(
      'is_correct', a.is_correct,
      'correct_option_id', (select o.id from public.options o where o.question_id = q.id and o.is_correct),
      'wrong_note', (select o.wrong_note from public.options o where o.id = a.option_id and not o.is_correct),
      'explanation', q.explanation, 'model_answer', q.model_answer) end)
  from public.session_questions sq
  join public.sessions se on se.id = sq.session_id
  join public.questions q on q.id = sq.question_id
  join public.subjects s on s.id = q.subject_id
  left join public.topics t on t.id = q.topic_id
  left join public.attempts a on a.session_id = sq.session_id and a.question_id = q.id
  where sq.session_id = p_session and sq.question_id = p_question
$$;

create function private.own_session(p_session uuid) returns public.sessions
language plpgsql security definer set search_path = '' as $$
declare s public.sessions; v_me uuid := private.me();
begin
  select * into s from public.sessions where id = p_session and user_id = v_me for update;
  if s.id is null then raise exception 'Session not found' using errcode = 'P0002'; end if;
  if s.finished_at is null and s.limit_s is not null and now() > s.started_at + make_interval(secs => s.limit_s + 5) then
    perform private.finish(s.id);
    select * into s from public.sessions where id = p_session;
  end if;
  return s;
end $$;

create function private.pool(p_user uuid, p_subject uuid, p_topics uuid[], p_filter text) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select q.id from public.questions q join public.subjects s on s.id = q.subject_id and s.visible
  where q.status = 'published'
    and (p_subject is null or q.subject_id = p_subject)
    and (coalesce(cardinality(p_topics), 0) = 0 or q.topic_id = any (p_topics))
    and case p_filter
      when 'new' then not exists (select 1 from public.attempts a where a.user_id = p_user and a.question_id = q.id)
      when 'wrong' then (select a.is_correct from public.attempts a where a.user_id = p_user and a.question_id = q.id and a.is_correct is not null order by a.created_at desc limit 1) is false
      when 'flagged' then exists (select 1 from public.flags f where f.user_id = p_user and f.question_id = q.id)
      else true end
$$;

create function public.count_pool(p_subject uuid, p_topics uuid[], p_filter text) returns int
language sql security definer set search_path = '' as
$$ select count(*)::int from private.pool(private.me(), p_subject, p_topics, p_filter) $$;

create function public.start_session(p_subject uuid, p_topics uuid[], p_mode public.practice_mode, p_count int, p_filter text, p_minutes int default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.me(); v_id uuid; n int;
begin
  insert into public.sessions (user_id, subject_id, mode, limit_s)
  values (v_me, p_subject, p_mode, case when p_mode = 'exam' then greatest(1, least(coalesce(p_minutes, 30), 360)) * 60 end)
  returning id into v_id;
  insert into public.session_questions (session_id, question_id, position)
  select v_id, x, row_number() over ()
  from (select p as x from private.pool(v_me, p_subject, p_topics, p_filter) p order by random() limit greatest(1, least(coalesce(p_count, 10), 100))) r;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'No questions match that choice yet'; end if;
  return v_id;
end $$;

create function public.get_session(p_session uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.sessions := private.own_session(p_session);
begin
  return jsonb_build_object('id', s.id, 'mode', s.mode, 'started_at', s.started_at, 'finished_at', s.finished_at,
    'seconds_left', case when s.limit_s is not null and s.finished_at is null then greatest(0, extract(epoch from s.started_at + make_interval(secs => s.limit_s) - now()))::int end,
    'subject', (select name from public.subjects where id = s.subject_id),
    'questions', (select jsonb_agg(private.question_json(s.id, sq.question_id) order by sq.position) from public.session_questions sq where sq.session_id = s.id));
end $$;

create function public.submit_answer(p_session uuid, p_question uuid, p_option uuid, p_text text, p_time_ms int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s public.sessions := private.own_session(p_session);
  v_type public.question_type; v_right boolean;
  v_ms int := greatest(0, least(coalesce(p_time_ms, 0), 1800000, extract(epoch from now() - s.started_at) * 1000 + 2000))::int;
begin
  if s.finished_at is not null then return jsonb_build_object('finished', true); end if;
  select q.type into v_type from public.questions q join public.session_questions sq on sq.question_id = q.id
  where sq.session_id = s.id and q.id = p_question;
  if v_type is null then raise exception 'Question not in this session'; end if;
  if v_type = 'mcq' then
    select o.is_correct into v_right from public.options o where o.id = p_option and o.question_id = p_question;
    if v_right is null then raise exception 'Pick one of the options'; end if;
  elsif btrim(coalesce(p_text, '')) = '' then raise exception 'Write an answer first';
  end if;
  if s.mode = 'study' then -- the first answer counts
    insert into public.attempts (session_id, question_id, user_id, option_id, answer_text, is_correct, time_ms)
    values (s.id, p_question, s.user_id, case when v_type = 'mcq' then p_option end, case when v_type = 'mcq' then '' else p_text end, v_right, v_ms)
    on conflict (session_id, question_id) do nothing;
  else -- exams may be changed until the end and stay unmarked
    insert into public.attempts (session_id, question_id, user_id, option_id, answer_text, time_ms)
    values (s.id, p_question, s.user_id, case when v_type = 'mcq' then p_option end, case when v_type = 'mcq' then '' else p_text end, v_ms)
    on conflict (session_id, question_id) do update set option_id = excluded.option_id, answer_text = excluded.answer_text, time_ms = excluded.time_ms;
  end if;
  return private.question_json(s.id, p_question);
end $$;

create function public.finish_session(p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.sessions := private.own_session(p_session);
begin perform private.finish(s.id); end $$;

create function public.toggle_flag(p_question uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.me();
begin
  delete from public.flags where user_id = v_me and question_id = p_question;
  if found then return false; end if;
  insert into public.flags values (v_me, p_question);
  return true;
end $$;

create function public.report_question(p_question uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.me();
begin
  if (select count(*) from public.reports where user_id = v_me and created_at > now() - interval '1 day') >= 30 then
    raise exception 'That is enough reports for today, thank you'; end if;
  if not exists (select 1 from public.session_questions sq join public.sessions s on s.id = sq.session_id where s.user_id = v_me and sq.question_id = p_question) then
    raise exception 'Question not found'; end if;
  insert into public.reports (question_id, user_id, note) values (p_question, v_me, btrim(p_note));
end $$;

-- ---------------------------------------------------------------- statistics

-- A day counts towards the streak once the daily goal is met. Today never breaks one.
create function private.streak(p_user uuid, out current int, out best int)
language sql stable security definer set search_path = '' as $$
  with good as (select day from public.attempts where user_id = p_user group by day having count(*) >= (select daily_goal from public.app_settings)),
  runs as (select count(*)::int as n, max(day) as last from (select day, day - (row_number() over (order by day))::int as g from good) x group by g)
  select coalesce(max(n) filter (where last >= (now() at time zone 'Africa/Cairo')::date - 1), 0), coalesce(max(n), 0) from runs
$$;

create function public.my_stats() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.me(); v_today date := (now() at time zone 'Africa/Cairo')::date; st record; r jsonb;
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

-- ---------------------------------------------------------------- parties

create function private.new_code() returns text
language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + (get_byte(b, i) % 31), 1), '')
  from (select extensions.gen_random_bytes(7) as b) r, generate_series(0, 6) i
$$;

create function public.create_party(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.me(); v_id uuid;
begin
  if (select count(*) from public.party_members where user_id = v_me) >= 10 then raise exception 'You can be in 10 parties at most'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 2 and 40 then raise exception 'Give the party a name of 2 to 40 letters'; end if;
  insert into public.parties (name, code, owner_id) values (btrim(p_name), private.new_code(), v_me) returning id into v_id;
  insert into public.party_members (party_id, user_id) values (v_id, v_me);
  return v_id;
end $$;

create function public.join_party(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.me(); v_id uuid;
begin
  select id into v_id from public.parties where code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) for update;
  if v_id is null then raise exception 'No party has that code'; end if;
  if exists (select 1 from public.party_members where party_id = v_id and user_id = v_me) then return v_id; end if;
  if (select count(*) from public.party_members where user_id = v_me) >= 10 then raise exception 'You can be in 10 parties at most'; end if;
  if (select count(*) from public.party_members where party_id = v_id) >= 30 then raise exception 'That party is full'; end if;
  insert into public.party_members (party_id, user_id) values (v_id, v_me);
  return v_id;
end $$;

create function public.leave_party(p_party uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.me(); v_next uuid;
begin
  perform 1 from public.parties where id = p_party for update;
  delete from public.party_members where party_id = p_party and user_id = v_me;
  if not found then return; end if;
  select user_id into v_next from public.party_members where party_id = p_party order by joined_at limit 1;
  if v_next is null then delete from public.parties where id = p_party;
  else update public.parties set owner_id = v_next where id = p_party and owner_id = v_me; end if;
end $$;

-- Removing someone also changes the code, so they cannot walk back in.
create function public.remove_member(p_party uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.me();
begin
  if p_user = v_me or not exists (select 1 from public.parties where id = p_party and owner_id = v_me) then raise exception 'Only the party owner can do that'; end if;
  delete from public.party_members where party_id = p_party and user_id = p_user;
  if found then update public.parties set code = private.new_code() where id = p_party; end if;
end $$;

create function public.my_parties() returns jsonb
language sql security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'members', (select count(*) from public.party_members x where x.party_id = p.id),
    'week', (select count(*) from public.attempts a join public.party_members x on x.user_id = a.user_id and x.party_id = p.id where a.day > (now() at time zone 'Africa/Cairo')::date - 7)) order by m.joined_at), '[]')
  from public.party_members m join public.parties p on p.id = m.party_id where m.user_id = private.me()
$$;

create function public.party_board(p_party uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.me(); p public.parties; v_from date := (now() at time zone 'Africa/Cairo')::date - 6;
begin
  select * into p from public.parties where id = p_party and exists (select 1 from public.party_members where party_id = p_party and user_id = v_me);
  if p.id is null then return null; end if;
  return jsonb_build_object('id', p.id, 'name', p.name, 'code', p.code, 'mine', p.owner_id = v_me,
    'members', (select jsonb_agg(x order by x.solved desc, x.name) from (
      select pr.id, pr.full_name as name, pr.id = v_me as me, pr.id = p.owner_id as owner, (private.streak(pr.id)).current as streak,
        count(a.id) as solved, count(a.is_correct) as graded, count(*) filter (where a.is_correct) as correct, coalesce(sum(a.time_ms), 0) as total_ms
      from public.party_members m join public.profiles pr on pr.id = m.user_id left join public.attempts a on a.user_id = pr.id and a.day >= v_from
      where m.party_id = p.id group by pr.id) x));
end $$;

-- ---------------------------------------------------------------- admin

create function public.save_question(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := nullif(p ->> 'id', '')::uuid; v_type public.question_type := p ->> 'type'; v_status public.question_status := p ->> 'status';
  v_opts jsonb := coalesce(p -> 'options', '[]'); v_images text[] := array(select jsonb_array_elements_text(coalesce(p -> 'images', '[]')));
begin
  if not private.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if btrim(coalesce(p ->> 'stem', '')) = '' then raise exception 'Write the question first'; end if;
  if v_type = 'mcq' then
    if jsonb_array_length(v_opts) > 8 then raise exception 'Use 8 options at most'; end if;
    if (select count(*) from jsonb_array_elements(v_opts) o where (o ->> 'is_correct')::boolean) > 1 then raise exception 'Mark only one option as correct'; end if;
  else v_opts := '[]'; end if;
  if v_status = 'published' then
    if v_type = 'mcq' and jsonb_array_length(v_opts) < 2 then raise exception 'Add at least two options'; end if;
    if v_type = 'mcq' and not exists (select 1 from jsonb_array_elements(v_opts) o where (o ->> 'is_correct')::boolean) then raise exception 'Mark the correct option'; end if;
    if v_type <> 'mcq' and btrim(coalesce(p ->> 'model_answer', '')) = '' then raise exception 'Write the model answer'; end if;
  end if;
  if v_id is null then
    insert into public.questions (subject_id, topic_id, type, status, stem, images, model_answer, explanation, created_by)
    values ((p ->> 'subject_id')::uuid, nullif(p ->> 'topic_id', '')::uuid, v_type, v_status, btrim(p ->> 'stem'), v_images, coalesce(p ->> 'model_answer', ''), coalesce(p ->> 'explanation', ''), auth.uid())
    returning id into v_id;
  else
    update public.questions set subject_id = (p ->> 'subject_id')::uuid, topic_id = nullif(p ->> 'topic_id', '')::uuid, type = v_type, status = v_status,
      stem = btrim(p ->> 'stem'), images = v_images, model_answer = coalesce(p ->> 'model_answer', ''), explanation = coalesce(p ->> 'explanation', ''), updated_at = now()
    where id = v_id;
    if not found then raise exception 'That question no longer exists'; end if;
  end if;
  delete from public.options where question_id = v_id and id not in (select (o ->> 'id')::uuid from jsonb_array_elements(v_opts) o where nullif(o ->> 'id', '') is not null);
  update public.options set is_correct = false where question_id = v_id; -- lets the correct mark move
  update public.options t set body = btrim(o.v ->> 'body'), is_correct = coalesce((o.v ->> 'is_correct')::boolean, false), wrong_note = btrim(coalesce(o.v ->> 'wrong_note', '')), position = o.n
  from jsonb_array_elements(v_opts) with ordinality o(v, n) where t.question_id = v_id and t.id = nullif(o.v ->> 'id', '')::uuid;
  insert into public.options (question_id, position, body, is_correct, wrong_note)
  select v_id, o.n, btrim(o.v ->> 'body'), coalesce((o.v ->> 'is_correct')::boolean, false), btrim(coalesce(o.v ->> 'wrong_note', ''))
  from jsonb_array_elements(v_opts) with ordinality o(v, n) where nullif(o.v ->> 'id', '') is null;
  -- a corrected answer key also corrects marks already given
  update public.attempts a set is_correct = o.is_correct from public.options o
  where a.question_id = v_id and o.id = a.option_id and a.is_correct is not null and a.is_correct <> o.is_correct;
  return v_id;
end $$;

create function public.import_questions(p_subject uuid, p_status public.question_status, p_rows jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare r jsonb; i int := 0; v_topic uuid; v_name text;
begin
  if not private.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if jsonb_array_length(p_rows) > 1000 then raise exception 'Import 1000 questions at a time'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    i := i + 1; v_topic := null; v_name := btrim(coalesce(r ->> 'topic', ''));
    if v_name <> '' then
      insert into public.topics (subject_id, name, position)
      values (p_subject, v_name, (select coalesce(max(position), 0) + 1 from public.topics where subject_id = p_subject)) on conflict (subject_id, name) do nothing;
      select id into v_topic from public.topics where subject_id = p_subject and name = v_name;
    end if;
    begin
      perform public.save_question((r - 'id') || jsonb_build_object('subject_id', p_subject, 'topic_id', v_topic, 'status', p_status));
    exception when others then raise exception 'Question %: %', i, sqlerrm; end;
  end loop;
  return i;
end $$;

-- Solved questions are archived instead, so nobody's statistics change.
create function public.delete_question(p_question uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if exists (select 1 from public.session_questions where question_id = p_question) then
    update public.questions set status = 'archived', updated_at = now() where id = p_question; return 'archived';
  end if;
  delete from public.questions where id = p_question; return 'deleted';
end $$;

create function public.admin_overview() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return jsonb_build_object(
    'people', (select count(*) from public.profiles where active),
    'active_week', (select count(distinct user_id) from public.attempts where day > (now() at time zone 'Africa/Cairo')::date - 7),
    'solved_week', (select count(*) from public.attempts where day > (now() at time zone 'Africa/Cairo')::date - 7),
    'published', (select count(*) from public.questions where status = 'published'), 'drafts', (select count(*) from public.questions where status = 'draft'),
    'subjects', (select coalesce(jsonb_agg(x order by x.position, x.name), '[]') from (select s.id, s.name, s.position, count(q.id) filter (where q.status = 'published') as published, count(q.id) filter (where q.status = 'draft') as drafts from public.subjects s left join public.questions q on q.subject_id = s.id group by s.id) x),
    'hardest', (select coalesce(jsonb_agg(x order by x.correct::numeric / x.graded), '[]') from (select q.id, q.stem, s.name as subject, count(a.is_correct) as graded, count(*) filter (where a.is_correct) as correct
      from public.attempts a join public.questions q on q.id = a.question_id and q.status = 'published' join public.subjects s on s.id = q.subject_id group by q.id, s.id having count(a.is_correct) >= 5
      order by avg(a.is_correct::int) limit 10) x),
    'reports', (select coalesce(jsonb_agg(x order by x.created_at), '[]') from (select r.id, r.note, r.created_at, r.question_id, q.stem, p.full_name as by from public.reports r join public.questions q on q.id = r.question_id join public.profiles p on p.id = r.user_id where not r.resolved order by r.created_at limit 50) x));
end $$;

-- ---------------------------------------------------------------- access rules

alter table public.app_settings enable row level security;
alter table public.access_list enable row level security;
alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.topics enable row level security;
alter table public.questions enable row level security;
alter table public.options enable row level security;
alter table public.sessions enable row level security;
alter table public.session_questions enable row level security;
alter table public.attempts enable row level security;
alter table public.flags enable row level security;
alter table public.reports enable row level security;
alter table public.parties enable row level security;
alter table public.party_members enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant select on public.profiles, public.subjects, public.topics, public.questions, public.options, public.reports, public.access_list to authenticated;
grant update (full_name) on public.profiles to authenticated;
grant insert, update, delete on public.subjects, public.topics to authenticated;
grant update (resolved) on public.reports to authenticated;
grant insert (email, role), delete on public.access_list to authenticated;

create policy "own profile, admins all" on public.profiles for select to authenticated using (id = (select auth.uid()) or (select private.is_admin()));
create policy "rename yourself" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "read visible subjects" on public.subjects for select to authenticated using ((visible and (select private.is_active())) or (select private.is_admin()));
create policy "admins manage subjects" on public.subjects for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "read topics" on public.topics for select to authenticated using ((select private.is_active()));
create policy "admins manage topics" on public.topics for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "admins read questions" on public.questions for select to authenticated using ((select private.is_admin()));
create policy "admins read options" on public.options for select to authenticated using ((select private.is_admin()));
create policy "admins read reports" on public.reports for select to authenticated using ((select private.is_admin()));
create policy "admins resolve reports" on public.reports for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "admins read access" on public.access_list for select to authenticated using ((select private.is_admin()));
create policy "owners add admins" on public.access_list for insert to authenticated with check ((select private.is_owner()) and role = 'admin');
create policy "owners remove admins" on public.access_list for delete to authenticated using ((select private.is_owner()) and role = 'admin');

revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_active(), private.is_admin(), private.is_owner() to authenticated;
grant execute on function
  public.count_pool(uuid, uuid[], text), public.start_session(uuid, uuid[], public.practice_mode, int, text, int), public.get_session(uuid),
  public.submit_answer(uuid, uuid, uuid, text, int), public.finish_session(uuid), public.toggle_flag(uuid), public.report_question(uuid, text), public.my_stats(),
  public.create_party(text), public.join_party(text), public.leave_party(uuid), public.remove_member(uuid, uuid), public.my_parties(), public.party_board(uuid),
  public.save_question(jsonb), public.import_questions(uuid, public.question_status, jsonb), public.delete_question(uuid), public.admin_overview()
  to authenticated;

-- ---------------------------------------------------------------- pictures

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('question-images', 'question-images', true, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
create policy "admins read pictures" on storage.objects for select to authenticated using (bucket_id = 'question-images' and (select private.is_admin()));
create policy "admins add pictures" on storage.objects for insert to authenticated with check (bucket_id = 'question-images' and (select private.is_admin()));
create policy "admins delete pictures" on storage.objects for delete to authenticated using (bucket_id = 'question-images' and (select private.is_admin()));
