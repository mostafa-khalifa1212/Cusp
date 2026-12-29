-- Marks for written answers, smart review, party messages, the course plan,
-- notifications, error alerts and deleting your own account.
-- Safe to run more than once.

-- ---------------------------------------------------------------- marks for written answers

-- `marks` holds the numbers of the key points a student ticked. `score` is 0 to 1 for every kind of question.
alter table public.attempts add column if not exists marks int[];
alter table public.attempts add column if not exists points_total int check (points_total between 1 and 60);
alter table public.attempts add column if not exists score numeric generated always as (
  case when is_correct is null then null
       when points_total is not null then cardinality(marks)::numeric / points_total
       when is_correct then 1 else 0 end) stored;

create or replace function private.question_json(p_session uuid, p_question uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', q.id, 'type', q.type, 'stem', q.stem, 'images', q.images,
    'subject', s.name, 'topic', t.name,
    'options', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'body', o.body) order by o.position), '[]') from public.options o where o.question_id = q.id),
    'flagged', exists (select 1 from public.flags f where f.user_id = se.user_id and f.question_id = q.id),
    'answer', case when a.id is not null then jsonb_build_object('option_id', a.option_id, 'text', a.answer_text, 'time_ms', a.time_ms) end,
    'reveal', case when se.finished_at is not null or (se.mode = 'study' and a.id is not null) then jsonb_build_object(
      'is_correct', a.is_correct, 'marks', a.marks, 'score', a.score,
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

-- Students mark their own written answers. Under 60% counts as wrong, so the question comes back.
create or replace function public.mark_answer(p_session uuid, p_question uuid, p_marks int[], p_total int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.sessions := private.own_session(p_session); v_marks int[];
begin
  if s.finished_at is null and s.mode = 'exam' then raise exception 'Hand the exam in first'; end if;
  if p_total is null or p_total not between 1 and 60 then raise exception 'That question has no key points'; end if;
  v_marks := array(select distinct m from unnest(coalesce(p_marks, '{}')) m where m between 0 and p_total - 1 order by m);
  update public.attempts a set marks = v_marks, points_total = p_total, is_correct = cardinality(v_marks)::numeric / p_total >= 0.6
  from public.questions q where a.session_id = s.id and a.question_id = p_question and q.id = a.question_id and q.type <> 'mcq';
  if not found then raise exception 'Answer the question first'; end if;
  return private.question_json(s.id, p_question);
end $$;

-- ---------------------------------------------------------------- smart review

-- A question you got wrong comes back after 1 day. Right then: again after 3 days, then after 7. Three times right and it is done.
create or replace function private.due(p_user uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  with g as (select question_id, day, is_correct, max(day) filter (where not is_correct) over (partition by question_id) as wrong_day
    from public.attempts where user_id = p_user and is_correct is not null),
  x as (select question_id, max(day) as last_day, count(distinct day) filter (where is_correct and day > wrong_day) as good
    from g where wrong_day is not null group by question_id)
  select question_id from x where good < 3 and last_day + (array[1, 3, 7])[good::int + 1] <= (now() at time zone 'Africa/Cairo')::date
$$;

create or replace function private.pool(p_user uuid, p_subject uuid, p_topics uuid[], p_filter text) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select q.id from public.questions q join public.subjects s on s.id = q.subject_id and s.visible
  where q.status = 'published'
    and (p_subject is null or q.subject_id = p_subject)
    and (coalesce(cardinality(p_topics), 0) = 0 or q.topic_id = any (p_topics))
    and case p_filter
      when 'new' then not exists (select 1 from public.attempts a where a.user_id = p_user and a.question_id = q.id)
      when 'wrong' then (select a.is_correct from public.attempts a where a.user_id = p_user and a.question_id = q.id and a.is_correct is not null order by a.created_at desc limit 1) is false
      when 'due' then q.id in (select private.due(p_user))
      when 'flagged' then exists (select 1 from public.flags f where f.user_id = p_user and f.question_id = q.id)
      else true end
$$;

-- p_kind: null for every type, 'mcq' or 'written'.
drop function if exists public.count_pool(uuid, uuid[], text);
create or replace function public.count_pool(p_subject uuid, p_topics uuid[], p_filter text, p_kind text default null) returns int
language sql security definer set search_path = '' as $$
  select count(*)::int from private.pool(private.me(), p_subject, p_topics, p_filter) p join public.questions q on q.id = p
  where p_kind is null or (q.type = 'mcq') = (p_kind = 'mcq')
$$;

-- Questions are spread over the chosen topics, so ten questions on five topics are two from each.
drop function if exists public.start_session(uuid, uuid[], public.practice_mode, int, text, int);
create or replace function public.start_session(p_subject uuid, p_topics uuid[], p_mode public.practice_mode, p_count int, p_filter text, p_minutes int default null, p_kind text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.me(); v_id uuid; n int;
begin
  if (select count(*) from public.sessions where user_id = v_me and started_at > now() - interval '1 day') >= 200 then raise exception 'That is a lot of sessions for one day. Finish one of them first'; end if;
  insert into public.sessions (user_id, subject_id, mode, limit_s)
  values (v_me, p_subject, p_mode, case when p_mode = 'exam' then greatest(1, least(coalesce(p_minutes, 30), 360)) * 60 end)
  returning id into v_id;
  insert into public.session_questions (session_id, question_id, position)
  select v_id, r.id, row_number() over (order by random())
  from (select x.id from (
      select q.id, row_number() over (partition by q.topic_id order by random()) as turn
      from private.pool(v_me, p_subject, p_topics, p_filter) p join public.questions q on q.id = p
      where p_kind is null or (q.type = 'mcq') = (p_kind = 'mcq')) x
    order by x.turn, random() limit greatest(1, least(coalesce(p_count, 10), 100))) r;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'No questions match that choice yet'; end if;
  return v_id;
end $$;

-- What the practice page needs to know besides the subjects.
create or replace function public.practice_info() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.me();
begin
  return jsonb_build_object('due', (select count(*) from private.pool(v_me, null, null, 'due')),
    'written', (select coalesce(jsonb_agg(distinct q.subject_id), '[]') from public.questions q where q.status = 'published' and q.type <> 'mcq'));
end $$;

-- ---------------------------------------------------------------- the plan of each course

alter table public.subjects add column if not exists overview text not null default '' check (char_length(overview) <= 4000);

do $$ begin
  if to_regclass('public.events') is null then
    create table public.events (
      id uuid primary key default gen_random_uuid(),
      subject_id uuid references public.subjects on delete cascade,
      kind text not null default 'lecture' check (kind in ('lecture', 'exam', 'other')),
      title text not null check (char_length(btrim(title)) between 1 and 120),
      day date not null,
      created_at timestamptz not null default now()
    );
    create index on public.events (day);
    insert into public.events (subject_id, kind, title, day)
    select s.id, 'exam', 'Mid-year exam', x.day::date
    from (values ('General microbiology', '2027-01-07'), ('Pharmacology', '2027-01-13'), ('Dental biomaterials', '2027-01-16'), ('General pathology', '2027-01-18')) x(name, day)
    join public.subjects s on s.name = x.name;
  end if;
end $$;
alter table public.events enable row level security;
revoke all on public.events from anon, authenticated;
grant select, insert, update, delete on public.events to authenticated;
drop policy if exists "read events" on public.events;
create policy "read events" on public.events for select to authenticated using ((select private.is_active()));
drop policy if exists "admins manage events" on public.events;
create policy "admins manage events" on public.events for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

-- Every topic of one subject with how far this person is. `added` is when its first question went in.
create or replace function public.subject_topics(p_subject uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.me();
begin
  return (select coalesce(jsonb_agg(x order by x.position), '[]') from (
    select t.id, t.name, t.position, t.subject_id, count(q.id) as total, min(q.created_at) as added,
      count(a.question_id) as done, coalesce(sum(a.graded), 0) as graded, coalesce(round(sum(a.correct), 1), 0) as correct
    from public.topics t join public.subjects s on s.id = t.subject_id and s.visible
    join public.questions q on q.topic_id = t.id and q.status = 'published'
    left join lateral (select z.question_id, count(z.score) as graded, sum(z.score) as correct from public.attempts z where z.user_id = v_me and z.question_id = q.id group by z.question_id) a on true
    where t.subject_id = p_subject group by t.id) x);
end $$;

-- ---------------------------------------------------------------- party messages

create table if not exists public.party_messages (
  id bigint generated always as identity primary key,
  party_id uuid not null references public.parties on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists party_messages_party on public.party_messages (party_id, id desc);
create index if not exists party_messages_user on public.party_messages (user_id, created_at desc);
alter table public.party_messages add column if not exists gone boolean not null default false; -- emptied by its writer, still counted against the limit for a day
alter table public.party_messages enable row level security;
revoke all on public.party_messages from anon, authenticated;
alter table public.party_members add column if not exists read_at timestamptz not null default now();

create or replace function private.member(p_party uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := private.me();
begin
  if not exists (select 1 from public.party_members where party_id = p_party and user_id = v_me) then raise exception 'You are not in this party' using errcode = '42501'; end if;
  return v_me;
end $$;

-- The newest 50, or the 50 before p_before. Reading them marks the party as read.
create or replace function public.party_chat(p_party uuid, p_before bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.member(p_party);
begin
  if p_before is null then
    update public.party_members set read_at = clock_timestamp() where party_id = p_party and user_id = v_me
      and exists (select 1 from public.party_messages c where c.party_id = p_party and c.user_id <> v_me and c.created_at > read_at);
  end if;
  return (select coalesce(jsonb_agg(x order by x.id), '[]') from (
    select c.id, c.body, c.created_at as at, p.full_name as name, c.user_id = v_me as me
    from public.party_messages c join public.profiles p on p.id = c.user_id
    where c.party_id = p_party and not c.gone and (p_before is null or c.id < p_before) order by c.id desc limit 50) x);
end $$;

create or replace function public.party_say(p_party uuid, p_body text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.member(p_party); v_id bigint;
begin
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 1000 then raise exception 'Write a message of up to 1000 letters'; end if;
  if (select count(*) from public.party_messages where user_id = v_me and created_at > now() - interval '1 minute') >= 15
    or (select count(*) from public.party_messages where user_id = v_me and created_at > now() - interval '1 day') >= 500 then raise exception 'You are sending messages too fast. Wait a little'; end if;
  delete from public.party_messages where user_id = v_me and gone and created_at < now() - interval '1 day';
  insert into public.party_messages (party_id, user_id, body) values (p_party, v_me, btrim(p_body)) returning id into v_id;
  return v_id;
end $$;

-- Your own messages, or any message in a party you own.
create or replace function public.party_unsay(p_message bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.me();
begin
  update public.party_messages c set gone = true, body = '-' from public.parties p
  where not c.gone and c.id = p_message and p.id = c.party_id and (c.user_id = v_me or p.owner_id = v_me)
    and exists (select 1 from public.party_members m where m.party_id = p.id and m.user_id = v_me);
  if not found then raise exception 'You can only delete your own messages'; end if;
end $$;

-- ---------------------------------------------------------------- notifications

alter table public.profiles add column if not exists tell_reminders boolean not null default true;
alter table public.profiles add column if not exists tell_lectures boolean not null default true;
alter table public.profiles add column if not exists tell_messages boolean not null default true;
grant update (tell_reminders, tell_lectures, tell_messages) on public.profiles to authenticated;

-- One row for every phone or browser that said yes.
create table if not exists public.devices (
  endpoint text primary key check (char_length(endpoint) <= 1000 and endpoint ~ '^https://([a-z0-9-]+\.)*(googleapis\.com|mozilla\.com|windows\.com|apple\.com)/'),
  user_id uuid not null references public.profiles on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index if not exists devices_user on public.devices (user_id);
alter table public.devices enable row level security;
revoke all on public.devices from anon, authenticated;

create or replace function public.add_device(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.me();
begin
  insert into public.devices (endpoint, user_id, p256dh, auth) values (p_endpoint, v_me, p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = v_me, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  delete from public.devices where user_id = v_me and endpoint not in (select endpoint from public.devices where user_id = v_me order by created_at desc limit 8);
end $$;
create or replace function public.remove_device(p_endpoint text) returns void
language sql security definer set search_path = '' as $$ delete from public.devices where endpoint = p_endpoint and user_id = private.me() $$;

-- ---------------------------------------------------------------- errors

create table if not exists public.errors (
  fingerprint text primary key check (char_length(fingerprint) <= 64),
  message text not null, detail text not null default '', path text not null default '',
  count int not null default 1, fixed boolean not null default false,
  first_at timestamptz not null default now(), last_at timestamptz not null default now(), told_at timestamptz
);
alter table public.errors enable row level security;
revoke all on public.errors from anon, authenticated;
grant select, update (fixed) on public.errors to authenticated;
drop policy if exists "owners read errors" on public.errors;
create policy "owners read errors" on public.errors for select to authenticated using ((select private.is_owner()));
drop policy if exists "owners fix errors" on public.errors;
create policy "owners fix errors" on public.errors for update to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));

-- The same error is one row. Returns true when the owner should hear about it: new, back after a fix, or quiet for a day.
create or replace function private.note_error(p_message text, p_detail text, p_path text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_msg text := left(btrim(coalesce(p_message, '')), 500); v_id text; v_tell boolean;
begin
  if v_msg = '' then return false; end if;
  -- numbers and ids differ from one visit to the next
  v_id := md5(regexp_replace(v_msg, '[0-9a-f-]{36}|[0-9]+', '#', 'gi') || regexp_replace(coalesce(p_path, ''), '[0-9a-f-]{36}|[0-9]+', '#', 'gi'));
  if (select count(*) from public.errors) >= 500 and not exists (select 1 from public.errors where fingerprint = v_id) then
    delete from public.errors where fingerprint in (select fingerprint from public.errors order by last_at limit 50); end if;
  insert into public.errors as e (fingerprint, message, detail, path) values (v_id, v_msg, left(coalesce(p_detail, ''), 4000), left(coalesce(p_path, ''), 200))
  on conflict (fingerprint) do update set count = e.count + 1, last_at = now(), detail = excluded.detail, path = excluded.path,
    told_at = case when e.fixed then null else e.told_at end, fixed = false;
  update public.errors set told_at = now() where fingerprint = v_id and (told_at is null or told_at < now() - interval '1 day')
    and (select count(*) from public.errors where told_at > now() - interval '1 hour') < 10 returning true into v_tell;
  return coalesce(v_tell, false);
end $$;

create table if not exists public.error_senders (user_id uuid primary key references public.profiles on delete cascade, day date not null, n int not null);
alter table public.error_senders enable row level security;
revoke all on public.error_senders from anon, authenticated;
create or replace function public.log_error(p_message text, p_detail text, p_path text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.me(); v_n int;
begin
  insert into public.error_senders as s values (v_me, current_date, 1)
  on conflict (user_id) do update set n = case when s.day = current_date then s.n + 1 else 1 end, day = current_date returning n into v_n;
  if v_n > 40 then return false; end if;
  return private.note_error(p_message, p_detail, p_path);
end $$;

-- ---------------------------------------------------------------- for the website's own server only (the secret key)

create table if not exists public.server_state (key text primary key, value jsonb not null);
alter table public.server_state enable row level security;
revoke all on public.server_state from anon, authenticated;

create or replace function public.server_log_error(p_message text, p_detail text, p_path text) returns boolean
language sql security definer set search_path = '' as $$ select private.note_error(p_message, p_detail, p_path) $$;

-- Stores the keys that sign notifications the first time, and returns the stored ones ever after.
create or replace function public.server_push_keys(p_new jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_new is not null then insert into public.server_state values ('push_keys', p_new) on conflict (key) do nothing; end if;
  return (select value from public.server_state where key = 'push_keys');
end $$;

create or replace function public.server_staff(p_owners_only boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'email', email)), '[]') from public.profiles where active and (role = 'owner' or (role = 'admin' and not p_owners_only))
$$;

create or replace function public.server_devices(p_users uuid[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('user', d.user_id, 'endpoint', d.endpoint, 'keys', jsonb_build_object('p256dh', d.p256dh, 'auth', d.auth))), '[]')
  from public.devices d join public.profiles p on p.id = d.user_id and p.active where d.user_id = any (p_users)
$$;
create or replace function public.server_lecture_fans() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct p.id), '{}') from public.profiles p join public.devices d on d.user_id = p.id where p.active and p.tell_lectures
$$;
create or replace function public.server_drop_devices(p_endpoints text[]) returns void
language sql security definer set search_path = '' as $$ delete from public.devices where endpoint = any (p_endpoints) $$;

-- Who should hear about a message: only the first one since they last looked, so a busy chat is one notification.
create or replace function public.server_message_audience(p_message bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('party', y.name, 'party_id', y.id, 'by', a.full_name, 'body', c.body, 'users', (
    select coalesce(jsonb_agg(m.user_id), '[]') from public.party_members m join public.profiles p on p.id = m.user_id
    where m.party_id = c.party_id and m.user_id <> c.user_id and p.tell_messages
      and (select count(*) from public.party_messages z where z.party_id = c.party_id and z.user_id <> m.user_id and z.created_at > m.read_at and z.id <= c.id) = 1))
  from public.party_messages c join public.parties y on y.id = c.party_id join public.profiles a on a.id = c.user_id where c.id = p_message and not c.gone
$$;

-- Tonight's reminders, once a day and only after 5 in the afternoon in Cairo. Nobody who met their goal is bothered.
create or replace function public.server_reminders(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_now timestamp := p_now at time zone 'Africa/Cairo'; v_goal int := (select daily_goal from public.app_settings);
begin
  if extract(hour from v_now) < 17 then return '[]'; end if;
  insert into public.server_state as s values ('reminders', to_jsonb(v_now::date::text))
  on conflict (key) do update set value = excluded.value where s.value <> excluded.value;
  if not found then return '[]'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('user', p.id, 'left', v_goal - coalesce(t.n, 0), 'streak', (private.streak(p.id)).current,
      'due', (select count(*) from private.pool(p.id, null, null, 'due')), 'open', o.j)), '[]')
    from public.profiles p
    left join lateral (select count(*)::int as n from public.attempts a where a.user_id = p.id and a.day = v_now::date) t on true
    left join lateral (
      select jsonb_build_object('id', s.id, 'subject', (select name from public.subjects where id = s.subject_id), 'answered', n.answered, 'total', n.total) as j
      from public.sessions s cross join lateral (select count(*) as total, count(a.id) as answered from public.session_questions q left join public.attempts a on a.session_id = q.session_id and a.question_id = q.question_id where q.session_id = s.id) n
      where s.user_id = p.id and s.finished_at is null and s.mode = 'study' and s.started_at > now() - interval '4 days' and n.answered between 1 and n.total - 1
      order by s.started_at desc limit 1) o on true
    where p.active and p.tell_reminders and coalesce(t.n, 0) < v_goal and exists (select 1 from public.devices d where d.user_id = p.id));
end $$;

-- ---------------------------------------------------------------- deleting your own account

create or replace function public.delete_me() returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.me(); r record;
begin
  if private.is_owner() then raise exception 'An owner cannot delete their own account here'; end if;
  for r in select party_id from public.party_members where user_id = v_me loop perform public.leave_party(r.party_id); end loop; -- a party passes to its next member
  delete from public.access_list where email = (select email from public.profiles where id = v_me);
  delete from auth.users where id = v_me;
end $$;

-- ---------------------------------------------------------------- statistics, now with part marks

create or replace function private.stats(v_me uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_today date := (now() at time zone 'Africa/Cairo')::date; st record; r jsonb;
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
      where s.visible group by s.id) x),
    'topics', (select coalesce(jsonb_agg(x order by x.correct::numeric / x.graded, x.graded desc), '[]') from (
      select t.id, t.name, s.name as subject, s.id as subject_id, count(a.is_correct) as graded, coalesce(round(sum(a.score), 1), 0) as correct
      from public.attempts a join public.questions q on q.id = a.question_id join public.topics t on t.id = q.topic_id join public.subjects s on s.id = t.subject_id
      where a.user_id = v_me and s.visible group by t.id, s.id having count(a.is_correct) > 0) x),
    'sessions', (select coalesce(jsonb_agg(x order by x.started_at desc), '[]') from (
      select s.id, s.mode, s.started_at, s.finished_at, (select name from public.subjects where id = s.subject_id) as subject,
        (select count(*) from public.session_questions sq where sq.session_id = s.id) as total,
        (select count(*) from public.session_questions sq join public.questions q on q.id = sq.question_id left join public.attempts z on z.session_id = sq.session_id and z.question_id = q.id where sq.session_id = s.id and (q.type = 'mcq' or z.is_correct is not null)) as mcqs,
        count(a.id) as answered, coalesce(round(sum(a.score), 1), 0) as correct
      from public.sessions s left join public.attempts a on a.session_id = s.id
      where s.user_id = v_me group by s.id order by s.started_at desc limit 10) x));
end $$;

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
        count(a.is_correct) as graded, coalesce(round(sum(a.score), 1), 0) as correct, sum(a.time_ms) as total_ms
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
      'graded', count(is_correct), 'correct', coalesce(round(sum(score), 1), 0),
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
        select s.id, s.name, s.position, count(a.id) as solved, count(a.is_correct) as graded, coalesce(round(sum(a.score), 1), 0) as correct,
          round(avg(a.time_ms) filter (where a.is_correct is not null)) as avg_ms
        from public.subjects s left join public.questions q on q.subject_id = s.id left join public.attempts a on a.question_id = q.id group by s.id) x));
end $$;

create or replace function public.admin_overview() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return jsonb_build_object(
    'people', (select count(*) from public.profiles where active),
    'active_week', (select count(distinct user_id) from public.attempts where day > (now() at time zone 'Africa/Cairo')::date - 7),
    'solved_week', (select count(*) from public.attempts where day > (now() at time zone 'Africa/Cairo')::date - 7),
    'published', (select count(*) from public.questions where status = 'published'), 'drafts', (select count(*) from public.questions where status = 'draft'),
    'subjects', (select coalesce(jsonb_agg(x order by x.position, x.name), '[]') from (select s.id, s.name, s.position, count(q.id) filter (where q.status = 'published') as published, count(q.id) filter (where q.status = 'draft') as drafts from public.subjects s left join public.questions q on q.subject_id = s.id group by s.id) x),
    'hardest', (select coalesce(jsonb_agg(x order by x.correct::numeric / x.graded), '[]') from (select q.id, q.stem, s.name as subject, count(a.is_correct) as graded, coalesce(round(sum(a.score), 1), 0) as correct
      from public.attempts a join public.questions q on q.id = a.question_id and q.status = 'published' join public.subjects s on s.id = q.subject_id group by q.id, s.id having count(a.is_correct) >= 5
      order by avg(a.score) limit 10) x),
    'reports', (select coalesce(jsonb_agg(x order by x.created_at), '[]') from (select r.id, r.note, r.created_at, r.question_id, q.stem, p.full_name as by from public.reports r join public.questions q on q.id = r.question_id join public.profiles p on p.id = r.user_id where not r.resolved order by r.created_at limit 50) x),
    'errors', (select coalesce(jsonb_agg(x order by x.last_at desc), '[]') from (select e.fingerprint as id, e.message, e.path, e.detail, e.count, e.last_at from public.errors e where not e.fixed and private.is_owner() order by e.last_at desc limit 30) x));
end $$;

create or replace function public.party_board(p_party uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.me(); p public.parties; v_from date := (now() at time zone 'Africa/Cairo')::date - 6;
begin
  select * into p from public.parties where id = p_party and exists (select 1 from public.party_members where party_id = p_party and user_id = v_me);
  if p.id is null then return null; end if;
  return jsonb_build_object('id', p.id, 'name', p.name, 'code', p.code, 'mine', p.owner_id = v_me,
    'members', (select jsonb_agg(x order by x.solved desc, x.name) from (
      select pr.id, pr.full_name as name, pr.id = v_me as me, pr.id = p.owner_id as owner, (private.streak(pr.id)).current as streak,
        count(a.id) as solved, count(a.is_correct) as graded, coalesce(round(sum(a.score), 1), 0) as correct, coalesce(sum(a.time_ms), 0) as total_ms
      from public.party_members m join public.profiles pr on pr.id = m.user_id left join public.attempts a on a.user_id = pr.id and a.day >= v_from
      where m.party_id = p.id group by pr.id) x));
end $$;

create or replace function public.my_parties() returns jsonb
language sql security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'unread', (select count(*) from public.party_messages c where c.party_id = p.id and not c.gone and c.user_id <> m.user_id and c.created_at > m.read_at), 'members', (select count(*) from public.party_members x where x.party_id = p.id),
    'week', (select count(*) from public.attempts a join public.party_members x on x.user_id = a.user_id and x.party_id = p.id where a.day > (now() at time zone 'Africa/Cairo')::date - 7)) order by m.joined_at), '[]')
  from public.party_members m join public.parties p on p.id = m.party_id where m.user_id = private.me()
$$;

-- ---------------------------------------------------------------- who may call what

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_active(), private.is_admin(), private.is_owner() to authenticated;
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname as name from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in (
    'count_pool', 'start_session', 'mark_answer', 'practice_info', 'subject_topics', 'party_chat', 'party_say', 'party_unsay', 'add_device', 'remove_device', 'log_error', 'delete_me',
    'server_log_error', 'server_push_keys', 'server_staff', 'server_devices', 'server_lecture_fans', 'server_drop_devices', 'server_message_audience', 'server_reminders') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to %s', f.sig, case when f.name like 'server\_%' then 'service_role' else 'authenticated' end);
  end loop;
end $$;
notify pgrst, 'reload schema';
