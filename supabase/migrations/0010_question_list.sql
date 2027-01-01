-- For admins: how often each question was solved, and how it went, in the list of questions. The list can be sorted by both.
-- Safe to run more than once. Needs 0003.

create index if not exists attempts_question_score on public.attempts (question_id) include (score);

-- Used as extra columns of public.questions. Empty for anyone who is not an admin.
create or replace function public.times_solved(public.questions) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.attempts a where a.question_id = $1.id and (select private.is_admin())
$$;
-- Written answers count by their share of the marks. Null while nothing is marked.
create or replace function public.percent_right(public.questions) returns int
language sql stable security definer set search_path = '' as $$
  select round(100 * avg(a.score))::int from public.attempts a where a.question_id = $1.id and (select private.is_admin())
$$;
revoke execute on function public.times_solved(public.questions), public.percent_right(public.questions) from public, anon;
grant execute on function public.times_solved(public.questions), public.percent_right(public.questions) to authenticated;
notify pgrst, 'reload schema';
