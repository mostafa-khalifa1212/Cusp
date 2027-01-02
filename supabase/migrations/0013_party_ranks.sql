-- Each of your parties with this week's order, for Home. Needs 0011 and 0012. Safe to run more than once.

-- The week starts on Saturday, like the weekly board. A question counts once if it was answered correctly at any time this week, written ones too
-- (half the marks or more). The board counts first answers to multiple choice only, so the two numbers often differ.
create or replace function public.my_party_ranks() returns jsonb
language sql stable security definer set search_path = '' as $$
  with mine as (
    select p.id, p.name, m.read_at, m.joined_at, m.user_id as me from public.party_members m join public.parties p on p.id = m.party_id where m.user_id = private.me()
  ), people as (
    select y.id as party_id, u.id, u.full_name, u.id = y.me as me from mine y join public.party_members o on o.party_id = y.id join public.profiles u on u.id = o.user_id
  ), sums as (
    select a.user_id, count(distinct a.question_id) filter (where a.is_correct or a.score >= 0.5)::int as correct, count(*)::int as solved
    from public.attempts a where a.user_id in (select id from people) and a.day >= private.week_of((now() at time zone 'Africa/Cairo')::date) group by a.user_id
  ), ranked as (
    select e.party_id, e.full_name as name, e.me, coalesce(s.correct, 0) as correct, coalesce(s.solved, 0) as solved,
      row_number() over (partition by e.party_id order by coalesce(s.correct, 0) desc, coalesce(s.solved, 0), e.full_name, e.id)::int as place from people e left join sums s on s.user_id = e.id
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'name', y.name, 'unread', c.n, 'people', r.people) order by r.solved desc, c.last desc nulls last, y.joined_at desc), '[]')
  from mine y
  join lateral (select sum(k.solved) as solved, jsonb_agg(jsonb_build_object('place', k.place, 'name', k.name, 'me', k.me, 'correct', k.correct) order by k.place) as people from ranked k where k.party_id = y.id) r on true
  join lateral (select count(*) filter (where m.kind = 'say' and m.user_id <> y.me and m.created_at > y.read_at) as n, max(m.created_at) as last from public.party_messages m where m.party_id = y.id and not m.gone) c on true
$$;
revoke execute on function public.my_party_ranks() from public, anon;
grant execute on function public.my_party_ranks() to authenticated;
notify pgrst, 'reload schema';
