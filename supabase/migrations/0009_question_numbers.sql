-- For admins, on the page of a question: how often it was solved, how it went, and by whom.
-- Safe to run more than once. Needs 0003.

-- An exam that is still running counts as solved, but not as right or wrong until it is handed in.
create or replace function public.question_numbers(p_question uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return (select jsonb_build_object('solved', count(*), 'people', count(distinct a.user_id), 'graded', count(a.score), 'correct', coalesce(round(sum(a.score), 1), 0), 'avg_ms', round(avg(a.time_ms)),
      'picks', (select coalesce(jsonb_agg(jsonb_build_object('body', o.body, 'right', o.is_correct, 'n', (select count(*) from public.attempts z where z.question_id = p_question and z.option_id = o.id)) order by o.position), '[]') from public.options o where o.question_id = p_question))
    from public.attempts a where a.question_id = p_question);
end $$;

-- The newest 300 answers, with names.
create or replace function public.question_people(p_question uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(x order by x.at desc), '[]') from (
    select a.id, a.user_id as person, p.full_name as name, a.score, a.time_ms as ms, a.created_at as at,
      (select count(*) from public.options z where z.question_id = o.question_id and z.position <= o.position) as pick
    from public.attempts a join public.profiles p on p.id = a.user_id left join public.options o on o.id = a.option_id
    where a.question_id = p_question order by a.created_at desc limit 300) x);
end $$;

revoke execute on function public.question_numbers(uuid), public.question_people(uuid) from public, anon;
grant execute on function public.question_numbers(uuid), public.question_people(uuid) to authenticated;
notify pgrst, 'reload schema';
