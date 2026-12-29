-- Import history: every import is remembered, and its questions can be published,
-- taken offline, archived or deleted together.
-- Safe to run more than once.

create table if not exists public.imports (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects on delete cascade,
  created_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  total int not null default 0,
  topics text[] not null default '{}' -- as they were named at the time, so the history still reads well after a delete
);
create index if not exists imports_created_at_idx on public.imports (created_at desc);
create index if not exists imports_subject_id_idx on public.imports (subject_id);
alter table public.questions add column if not exists import_id uuid references public.imports on delete set null;
create index if not exists questions_import_id_idx on public.questions (import_id);
alter table public.imports enable row level security;
revoke all on public.imports from anon, authenticated; -- only reached through the functions below

create or replace function public.import_questions(p_subject uuid, p_status public.question_status, p_rows jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare r jsonb; i int := 0; v_topic uuid; v_name text; v_import uuid; v_question uuid;
begin
  if not private.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if jsonb_array_length(p_rows) > 1000 then raise exception 'Import 1000 questions at a time'; end if;
  if jsonb_array_length(p_rows) = 0 then return 0; end if;
  insert into public.imports (subject_id, created_by, total, topics)
  values (p_subject, auth.uid(), jsonb_array_length(p_rows), array(select x.name from (select btrim(e.v ->> 'topic') as name, min(e.n) as n from jsonb_array_elements(p_rows) with ordinality e(v, n) group by 1) x where x.name <> '' order by x.n))
  returning id into v_import;
  for r in select * from jsonb_array_elements(p_rows) loop
    i := i + 1; v_topic := null; v_name := btrim(coalesce(r ->> 'topic', ''));
    if v_name <> '' then
      insert into public.topics (subject_id, name, position)
      values (p_subject, v_name, (select coalesce(max(position), 0) + 1 from public.topics where subject_id = p_subject)) on conflict (subject_id, name) do nothing;
      select id into v_topic from public.topics where subject_id = p_subject and name = v_name;
    end if;
    begin
      v_question := public.save_question((r - 'id') || jsonb_build_object('subject_id', p_subject, 'topic_id', v_topic, 'status', p_status));
    exception when others then raise exception 'Question %: %', i, sqlerrm; end;
    update public.questions set import_id = v_import where id = v_question;
  end loop;
  return i;
end $$;

create or replace function public.import_history(p_limit int default 100) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(x order by x.created_at desc, x.id), '[]') from (
    select i.id, i.created_at, i.total, i.topics, s.id as subject_id, s.name as subject, p.full_name as by, c.published, c.draft, c.archived, c.solved
    from (select * from public.imports order by created_at desc, id limit least(greatest(p_limit, 1), 500)) i
    join public.subjects s on s.id = i.subject_id left join public.profiles p on p.id = i.created_by
    cross join lateral (select count(*) filter (where q.status = 'published') as published, count(*) filter (where q.status = 'draft') as draft, count(*) filter (where q.status = 'archived') as archived,
      count(*) filter (where exists (select 1 from public.session_questions sq where sq.question_id = q.id)) as solved from public.questions q where q.import_id = i.id) c) x);
end $$;

-- p_to: published, draft, archived or deleted. Like deleting one question, deleting an import archives what students already
-- opened, so nobody's statistics change. Archived questions only come back when the whole import is archived: otherwise they
-- were put away one by one, on purpose.
create or replace function public.change_import(p_import uuid, p_to text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_all boolean; v_changed int := 0; v_kept int := 0;
begin
  if not private.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if p_to is null or p_to not in ('published', 'draft', 'archived', 'deleted') then raise exception 'Unknown choice'; end if;
  perform 1 from public.imports where id = p_import for update;
  if not found then raise exception 'That import no longer exists'; end if;
  if p_to = 'deleted' then
    delete from public.questions q where q.import_id = p_import and not exists (select 1 from public.session_questions sq where sq.question_id = q.id);
    get diagnostics v_changed = row_count;
    update public.questions set status = 'archived', updated_at = now() where import_id = p_import and status <> 'archived';
    select count(*) into v_kept from public.questions where import_id = p_import;
  else
    v_all := not exists (select 1 from public.questions where import_id = p_import and status <> 'archived');
    update public.questions q set status = p_to::public.question_status, updated_at = now()
    where q.import_id = p_import and q.status::text <> p_to and (q.status <> 'archived' or v_all)
      and (p_to <> 'published' or case when q.type = 'mcq' then exists (select 1 from public.options o where o.question_id = q.id and o.is_correct) and (select count(*) from public.options o where o.question_id = q.id) > 1 else btrim(q.model_answer) <> '' end);
    get diagnostics v_changed = row_count;
    if p_to = 'published' then select count(*) into v_kept from public.questions where import_id = p_import and (status = 'draft' or v_all and status = 'archived'); end if;
  end if;
  return jsonb_build_object('changed', v_changed, 'kept', v_kept);
end $$;

-- Imports from before this history existed: an import writes its questions within moments of each other, which nobody does by hand.
do $$ declare g record; v_import uuid; begin
  for g in
    with step as (select q.id, q.subject_id, q.created_by, q.created_at, q.topic_id,
        case when q.created_at - lag(q.created_at) over w <= interval '2 seconds' then 0 else 1 end as fresh
      from public.questions q where q.import_id is null window w as (partition by q.subject_id, q.created_by order by q.created_at, q.id)),
    batch as (select *, sum(fresh) over (partition by subject_id, created_by order by created_at, id) as n from step)
    select b.subject_id, b.created_by, min(b.created_at) as at, count(*)::int as total, array_agg(b.id) as ids,
      array(select t.name from public.topics t where t.id = any (array_agg(b.topic_id)) order by t.position, t.name) as topics
    from batch b group by b.subject_id, b.created_by, b.n having count(*) > 1
  loop
    insert into public.imports (subject_id, created_by, created_at, total, topics) values (g.subject_id, g.created_by, g.at, g.total, g.topics) returning id into v_import;
    update public.questions set import_id = v_import where id = any (g.ids);
  end loop;
end $$;

revoke execute on function public.import_questions(uuid, public.question_status, jsonb), public.import_history(int), public.change_import(uuid, text) from public, anon;
grant execute on function public.import_questions(uuid, public.question_status, jsonb), public.import_history(int), public.change_import(uuid, text) to authenticated;
notify pgrst, 'reload schema';
