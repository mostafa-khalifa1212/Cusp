import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'
import { classIn, mySubjects, studyYear } from '../src/lib/year.ts'
import { ANON, SERVICE, URL_, addUser, signIn, sql } from './local.mjs'

const tag = Date.now().toString(36)
const E = { owner: `owner-${tag}@example.com`, s1: `one-${tag}@dent.asu.edu.eg`, s2: `two-${tag}@dent.asu.edu.eg`, late: `late-${tag}@example.com` }
let owner, s1, s2, subject, ids
const ok = async (p) => { const { data, error } = await p; assert.equal(error, null, error?.message); return data }
const fails = async (p, re) => { const { error } = await p; assert.ok(error, 'should have been refused'); if (re) assert.match(error.message, re) }
const mcq = (n) => ({ type: 'mcq', status: 'published', subject_id: subject, stem: `Test ${n}`, explanation: 'because', options: [{ body: 'no', wrong_note: 'not this' }, { body: 'yes', is_correct: true }, { body: 'nope' }] })
const start = (c, mode, count = 10, filter = 'all', minutes = null) => ok(c.rpc('start_session', { p_subject: subject, p_topics: [], p_mode: mode, p_count: count, p_filter: filter, p_minutes: minutes }))
const answer = (c, s, q, o, t = null) => c.rpc('submit_answer', { p_session: s, p_question: q, p_option: o, p_text: t, p_time_ms: 1200 })

before(async () => {
  sql(`insert into public.access_list (email, role) values ('${E.owner}', 'owner')`)
  addUser(E.owner, 'Owner', 'google'); addUser(E.s1, 'Student One'); addUser(E.s2, 'Student Two')
  ;[owner, s1, s2] = await Promise.all([E.owner, E.s1, E.s2].map(signIn))
  subject = (await ok(owner.from('subjects').insert({ name: `Subject ${tag}` }).select().single())).id
  ids = []
  for (let i = 0; i < 12; i++) ids.push(await ok(owner.rpc('save_question', { p: mcq(i) })))
})

test('only the right people can create an account', () => {
  assert.throws(() => addUser(`x-${tag}@gmail.com`, 'X', 'azure'), /cusp_not_allowed/)
  assert.throws(() => addUser(`x-${tag}@dent.asu.edu.eg.evil.com`, 'X', 'azure'), /cusp_not_allowed/)
  assert.throws(() => addUser(`x-${tag}@dent.asu.edu.eg`, 'X', 'email'), /cusp_not_allowed/)
  addUser(`g-${tag}@gmail.com`, 'G', 'google')
  assert.equal(sql(`select role from public.profiles where email = 'g-${tag}@gmail.com'`), 'student')
  sql('update public.app_settings set google_open = false')
  try { assert.throws(() => addUser(`h-${tag}@gmail.com`, 'H', 'google'), /cusp_not_allowed/) } finally { sql('update public.app_settings set google_open = true') }
})
test('signed-out visitors get nothing', async () => {
  const c = createClient(URL_, ANON, { auth: { persistSession: false } })
  for (const t of ['questions', 'options', 'profiles', 'subjects', 'attempts', 'access_list']) await fails(c.from(t).select())
  await fails(c.rpc('my_stats')); await fails(c.rpc('admin_overview'))
})
test('students cannot read answers, promote themselves or edit', async () => {
  assert.deepEqual(await ok(s1.from('options').select()), []); assert.deepEqual(await ok(s1.from('questions').select()), [])
  await fails(s1.from('attempts').select()); await fails(s1.from('sessions').select())
  assert.equal((await ok(s1.from('profiles').select())).length, 1)
  await fails(s1.from('profiles').update({ role: 'owner' }).eq('email', E.s1))
  await fails(s1.from('access_list').insert({ email: E.s1, role: 'admin' }))
  await fails(s1.rpc('save_question', { p: mcq(1) }), /Admins only/); await fails(s1.rpc('admin_overview'), /Admins only/)
  await fails(s1.rpc('delete_question', { p_question: ids[0] }), /Admins only/); await fails(s1.rpc('import_questions', { p_subject: subject, p_status: 'published', p_rows: [] }), /Admins only/)
  await fails(s1.storage.from('question-images').upload(`${tag}.png`, new Blob(['x'], { type: 'image/png' })))
})
test('study mode reveals only after answering, and the first answer counts', async () => {
  const id = await start(s1, 'study'); const s = await ok(s1.rpc('get_session', { p_session: id }))
  assert.equal(s.questions.length, 10); assert.ok(s.questions.every((q) => q.reveal === null && !('is_correct' in q.options[0])))
  const q = s.questions[0], wrong = q.options.find((o) => o.body === 'no'), right = q.options.find((o) => o.body === 'yes')
  const a = await ok(answer(s1, id, q.id, wrong.id))
  assert.equal(a.reveal.is_correct, false); assert.equal(a.reveal.wrong_note, 'not this'); assert.equal(a.reveal.correct_option_id, right.id)
  assert.equal((await ok(answer(s1, id, q.id, right.id))).reveal.is_correct, false)
  await fails(answer(s2, id, q.id, right.id), /not found/); await fails(s2.rpc('get_session', { p_session: id }), /not found/)
  for (const x of s.questions.slice(1)) await ok(answer(s1, id, x.id, x.options.find((o) => o.body === 'yes').id))
  const st = await ok(s1.rpc('my_stats'))
  assert.deepEqual([st.solved, st.correct, st.graded, st.streak, st.solved_today], [10, 9, 10, 1, 10])
  assert.equal(await ok(s1.rpc('count_pool', { p_subject: subject, p_topics: [], p_filter: 'new' })), 2)
  assert.equal(await ok(s1.rpc('count_pool', { p_subject: subject, p_topics: [], p_filter: 'wrong' })), 1)
})
test('exams stay sealed until finished, then are marked', async () => {
  const id = await start(s2, 'exam', 3); const s = await ok(s2.rpc('get_session', { p_session: id })); const [q, r] = s.questions
  const pick = (x, b) => x.options.find((o) => o.body === b).id
  assert.ok(s.seconds_left > 1700); assert.equal((await ok(answer(s2, id, q.id, pick(q, 'no')))).reveal, null)
  assert.equal((await ok(s2.rpc('my_stats'))).graded, 0)
  await ok(answer(s2, id, q.id, pick(q, 'yes'))); await ok(answer(s2, id, r.id, pick(r, 'no')))
  await ok(s2.rpc('finish_session', { p_session: id }))
  const f = await ok(s2.rpc('get_session', { p_session: id }))
  assert.deepEqual(f.questions.map((x) => x.reveal.is_correct), [true, false, null])
  assert.equal((await ok(answer(s2, id, q.id, pick(q, 'no')))).finished, true)
  const st = await ok(s2.rpc('my_stats')); assert.deepEqual([st.correct, st.graded, st.sessions[0].mcqs], [1, 2, 3])
})
test('an exam closes itself when time is up', async () => {
  const id = await start(s2, 'exam', 2, 'all', 1); const s = await ok(s2.rpc('get_session', { p_session: id }))
  sql(`update public.sessions set started_at = now() - interval '2 minutes' where id = '${id}'`)
  assert.equal((await ok(answer(s2, id, s.questions[0].id, s.questions[0].options[0].id))).finished, true)
  assert.ok((await ok(s2.rpc('get_session', { p_session: id }))).finished_at)
})
test('written questions show the model answer after submitting', async () => {
  await fails(owner.rpc('save_question', { p: { type: 'compare', status: 'published', subject_id: subject, stem: 'W' } }), /model answer/)
  const w = await ok(owner.rpc('save_question', { p: { type: 'compare', status: 'published', subject_id: subject, stem: 'W', model_answer: 'MODEL' } }))
  const id = await start(s1, 'study', 10, 'new'); const q = (await ok(s1.rpc('get_session', { p_session: id }))).questions.find((x) => x.id === w)
  assert.equal(q.reveal, null); await fails(answer(s1, id, w, null, '  '), /Write an answer/)
  const a = await ok(answer(s1, id, w, null, 'mine')); assert.equal(a.reveal.model_answer, 'MODEL'); assert.equal(a.reveal.is_correct, null)
})
test('fixing an answer key fixes marks; solved questions are archived, not deleted', async () => {
  const before = await ok(s1.rpc('my_stats'))
  const qid = sql(`select question_id from public.attempts a join public.profiles p on p.id = a.user_id where p.email = '${E.s1}' and is_correct is false limit 1`)
  const opts = await ok(owner.from('options').select().eq('question_id', qid).order('position'))
  await ok(owner.rpc('save_question', { p: { ...mcq('fixed'), id: qid, options: opts.map((o) => ({ ...o, is_correct: o.body === 'no' })) } }))
  assert.equal((await ok(s1.rpc('my_stats'))).correct, before.correct + 1)
  assert.equal(await ok(owner.rpc('delete_question', { p_question: qid })), 'archived')
  assert.equal((await ok(s1.rpc('my_stats'))).solved, before.solved)
  assert.equal(await ok(owner.rpc('delete_question', { p_question: await ok(owner.rpc('save_question', { p: mcq('tmp') })) })), 'deleted')
})
test('bad questions are refused and bulk import is all or nothing', async () => {
  await fails(owner.rpc('save_question', { p: { ...mcq(1), options: [{ body: 'a' }, { body: 'b' }] } }), /correct option/)
  await fails(owner.rpc('save_question', { p: { ...mcq(1), options: [{ body: 'a', is_correct: true }, { body: 'b', is_correct: true }] } }), /only one/)
  const n = async () => (await ok(owner.from('questions').select('id').eq('subject_id', subject))).length, was = await n()
  await fails(owner.rpc('import_questions', { p_subject: subject, p_status: 'published', p_rows: [{ ...mcq(1), topic: 'T' }, { type: 'mcq', stem: 'x', options: [] }] }), /Question 2/)
  assert.equal(await n(), was)
  assert.equal(await ok(owner.rpc('import_questions', { p_subject: subject, p_status: 'draft', p_rows: [{ ...mcq(1), topic: 'T' }, { ...mcq(2), topic: 'T' }] })), 2)
  assert.equal((await ok(owner.from('topics').select().eq('subject_id', subject))).length, 1)
})
test('owners grant and remove admins; admins cannot', async () => {
  await ok(owner.from('access_list').insert({ email: E.s2, role: 'admin' })); await ok(owner.from('access_list').insert({ email: E.late, role: 'admin' }))
  await ok(s2.rpc('admin_overview')); await fails(s2.from('access_list').insert({ email: E.s1, role: 'admin' }))
  await ok(s2.from('access_list').delete().eq('email', E.owner)); await ok(owner.rpc('admin_overview'))
  await fails(owner.from('access_list').insert({ email: `z-${tag}@a.com`, role: 'owner' }))
  addUser(E.late, 'Late', 'google'); const late = await signIn(E.late); await ok(late.rpc('admin_overview'))
  await ok(owner.from('access_list').delete().in('email', [E.s2, E.late]))
  await fails(s2.rpc('admin_overview'), /Admins only/); await ok(s2.rpc('my_stats')); await ok(late.rpc('my_stats'))
})
test('admins see who is online and everyone\'s statistics; students cannot', async () => {
  for (const [f, a] of [['admin_people'], ['admin_activity'], ['admin_person', { p_user: sql(`select id from public.profiles where email='${E.s2}'`) }]]) await fails(s1.rpc(f, a), /Admins only/)
  await fails(s1.schema('private').rpc('stats', {})); await fails(createClient(URL_, ANON).rpc('seen'))
  const find = async () => (await ok(owner.rpc('admin_people', { p_search: E.s1.toUpperCase() }))).people
  sql(`update public.profiles set last_seen_at = now() - interval '1 hour' where email = '${E.s1}'`)
  assert.equal((await find())[0].online, false); await ok(s1.rpc('seen'))
  const [p] = await find(), mine = await ok(s1.rpc('my_stats')); assert.equal(p.online, true)
  assert.deepEqual([p.solved, p.graded, p.correct, p.streak], [mine.solved, mine.graded, mine.correct, mine.streak])
  assert.deepEqual((await ok(owner.rpc('admin_person', { p_user: p.id }))).stats, mine)
  await fails(s1.from('profiles').update({ last_seen_at: null }).eq('id', p.id))
  const a = await ok(owner.rpc('admin_activity')); assert.equal(a.days.length, 14); assert.ok(a.online.some((x) => x.id === p.id)); assert.equal(a.days[13].n, a.solved_today)
  for (const s of ['seen', 'week', 'solved', 'correct', 'joined']) await ok(owner.rpc('admin_people', { p_sort: s }))
})
test('parties show statistics to members only', async () => {
  const p = await ok(s1.rpc('create_party', { p_name: 'Night owls' })); const b = await ok(s1.rpc('party_board', { p_party: p }))
  assert.equal(await ok(s2.rpc('party_board', { p_party: p })), null); await fails(s2.rpc('join_party', { p_code: 'NOPE' }), /No party/); await fails(s2.from('parties').select())
  await ok(s2.rpc('join_party', { p_code: ` ${b.code.toLowerCase()} ` }))
  const c = await ok(s2.rpc('party_board', { p_party: p })); assert.equal(c.members.length, 2); assert.equal('email' in c.members[0], false)
  const u2 = c.members.find((m) => m.me).id, u1 = c.members.find((m) => !m.me).id
  await fails(s2.rpc('remove_member', { p_party: p, p_user: u1 }), /owner/); await ok(s1.rpc('remove_member', { p_party: p, p_user: u2 }))
  await fails(s2.rpc('join_party', { p_code: b.code }), /No party/)
  await ok(s2.rpc('join_party', { p_code: (await ok(s1.rpc('party_board', { p_party: p }))).code })); await ok(s1.rpc('leave_party', { p_party: p }))
  assert.equal((await ok(s2.rpc('party_board', { p_party: p }))).mine, true); await ok(s2.rpc('leave_party', { p_party: p })); assert.equal(sql(`select count(*) from public.parties where id='${p}'`), '0')
})
test('admins can upload pictures', async () => {
  await ok(owner.storage.from('question-images').upload(`${tag}.png`, new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' })))
  await fails(owner.storage.from('question-images').upload(`${tag}.svg`, new Blob(['<svg/>'], { type: 'image/svg+xml' })))
})

const service = createClient(URL_, SERVICE, { auth: { persistSession: false } })
const uid = (email) => sql(`select id from public.profiles where email = '${email}'`)
const written = (stem, subj = subject) => ok(owner.rpc('save_question', { p: { type: 'enumerate', status: 'published', subject_id: subj, stem, model_answer: 'a\nb\nc\nd\ne' } }))
const fresh = async (k) => { addUser(`${k}-${tag}@dent.asu.edu.eg`, k); return signIn(`${k}-${tag}@dent.asu.edu.eg`) }

test('students mark written answers by key points, and part marks count', async () => {
  const c = await fresh('marker'), sub = (await ok(owner.from('subjects').insert({ name: `Marks ${tag}` }).select().single())).id
  const go = (mode) => ok(c.rpc('start_session', { p_subject: sub, p_topics: [], p_mode: mode, p_count: 10, p_filter: 'all', p_minutes: 10 })), q = await written('five', sub)
  const mark = (s, m, t = 5) => c.rpc('mark_answer', { p_session: s, p_question: q, p_marks: m, p_total: t })
  const s = await go('study'); await fails(mark(s, [0]), /Answer the question first/); assert.equal((await ok(answer(c, s, q, null, 'mine'))).reveal.marks, null)
  const r = (await ok(mark(s, [3, 0, 0, 9, -1]))).reveal; assert.deepEqual([r.marks, r.score, r.is_correct], [[0, 3], 0.4, false])
  assert.equal(await ok(c.rpc('count_pool', { p_subject: sub, p_topics: [], p_filter: 'wrong' })), 1)
  assert.equal((await ok(mark(s, [0, 1, 2]))).reveal.is_correct, true); await fails(mark(s, [0], 0), /key points/); await fails(s1.rpc('mark_answer', { p_session: s, p_question: q, p_marks: [], p_total: 5 }), /not found/)
  let st = await ok(c.rpc('my_stats')); assert.deepEqual([st.correct, st.graded, st.sessions[0].correct, st.sessions[0].mcqs], [0.6, 1, 0.6, 1])
  const e = await go('exam'); await ok(answer(c, e, q, null, 'x')); await fails(mark(e, [0]), /Hand the exam in/); await ok(c.rpc('finish_session', { p_session: e })); await ok(mark(e, [0, 1, 2, 3, 4]))
  st = await ok(c.rpc('my_stats')); assert.deepEqual([st.correct, st.graded], [1.6, 2])
  assert.equal(await ok(c.rpc('count_pool', { p_subject: sub, p_topics: [], p_filter: 'all', p_kind: 'mcq' })), 0); assert.equal(await ok(c.rpc('count_pool', { p_subject: sub, p_topics: [], p_filter: 'all', p_kind: 'written' })), 1)
})
test('mistakes come back after 1, 3 and 7 days, then leave', async () => {
  const c = await fresh('review'), id = uid(`review-${tag}@dent.asu.edu.eg`), q = await ok(owner.rpc('save_question', { p: mcq('comes back') }))
  const put = (right, ago) => sql(`with s as (insert into public.sessions (user_id, mode) values ('${id}', 'study') returning id), x as (insert into public.session_questions select id, '${q}', 1 from s returning session_id) select 1`) &&
    sql(`insert into public.attempts (session_id, question_id, user_id, is_correct, time_ms, day, created_at) select sq.session_id, '${q}', '${id}', ${right}, 1, (now() at time zone 'Africa/Cairo')::date - ${ago}, now() - interval '${ago} days' from public.session_questions sq join public.sessions s on s.id = sq.session_id where s.user_id = '${id}' and not exists (select 1 from public.attempts a where a.session_id = sq.session_id)`)
  const due = () => ok(c.rpc('count_pool', { p_subject: null, p_topics: [], p_filter: 'due' })), shift = (n) => sql(`update public.attempts set day = day - ${n} where user_id = '${id}'`)
  put(false, 0); assert.equal(await due(), 0); put(true, 0); shift(1); assert.equal(await due(), 1, 'right again the same day is not a review')
  put(true, 0); assert.equal(await due(), 0); shift(2); assert.equal(await due(), 0); shift(1); assert.equal(await due(), 1)
  put(true, 0); shift(6); assert.equal(await due(), 0); shift(1); assert.equal(await due(), 1); put(true, 0); shift(30); assert.equal(await due(), 0)
  put(false, 0); shift(1); assert.equal((await ok(c.rpc('practice_info'))).due, 1); assert.equal((await ok(c.rpc('my_stats'))).due, 1)
})
test('a session is spread over the chosen topics', async () => {
  const sub = (await ok(owner.from('subjects').insert({ name: `Spread ${tag}` }).select().single())).id
  await ok(owner.rpc('import_questions', { p_subject: sub, p_status: 'published', p_rows: [...Array(20)].map((_, i) => ({ ...mcq(i), topic: i < 17 ? 'Lec. 1 Big' : 'Lec. 2 Small' })) }))
  const s = await ok(s1.rpc('get_session', { p_session: await ok(s1.rpc('start_session', { p_subject: sub, p_topics: [], p_mode: 'study', p_count: 6, p_filter: 'all' })) }))
  assert.equal(s.questions.filter((q) => q.topic === 'Lec. 2 Small').length, 3)
  const t = await ok(s1.rpc('subject_topics', { p_subject: sub })); assert.deepEqual(t.map((x) => [x.name, x.total, x.done]), [['Lec. 1 Big', 17, 0], ['Lec. 2 Small', 3, 0]])
})
test('party messages: members only, limited, deletable, one alert until read', async () => {
  const p = await ok(s1.rpc('create_party', { p_name: 'Chatty' })), code = (await ok(s1.rpc('party_board', { p_party: p }))).code
  const say = (c, t) => c.rpc('party_say', { p_party: p, p_body: t }), read = (c) => c.rpc('party_chat', { p_party: p }), who = async (id) => (await ok(service.rpc('server_message_audience', { p_message: id }))).users
  await fails(say(s2, 'hi'), /not in this party/); await fails(read(s2), /not in this party/); await fails(s1.from('party_messages').select())
  await ok(s2.rpc('join_party', { p_code: code })); await fails(say(s1, '  '), /Write a message/)
  const a = await ok(say(s1, ' first ')), b = await ok(say(s1, 'second')); assert.deepEqual(await who(a), [uid(E.s2)]); assert.deepEqual(await who(b), [])
  assert.equal((await ok(s2.rpc('my_parties'))).find((x) => x.id === p).unread, 2)
  const l = await ok(read(s2)); assert.deepEqual(l.map((m) => [m.kind, m.body, m.me]), [['join', 'joined the party', true], ['say', 'first', false], ['say', 'second', false]]); assert.equal((await ok(s2.rpc('my_parties'))).find((x) => x.id === p).unread, 0)
  const d = await ok(say(s1, 'third')); assert.deepEqual(await who(d), [uid(E.s2)])
  const m = await ok(say(s2, 'mine')); await fails(s2.rpc('party_unsay', { p_message: a }), /your own/); await ok(s1.rpc('party_unsay', { p_message: m })); assert.equal((await ok(read(s1))).length, 4); await fails(s2.rpc('party_unsay', { p_message: m }), /your own/)
  for (let i = 0; i < 14; i++) await ok(say(s2, `x${i}`)); await fails(say(s2, 'too many'), /too fast/)
  await ok(s2.rpc('leave_party', { p_party: p })); await fails(read(s2), /not in this party/)
})
test('joining a party: said once, the owner hears, and email only to people who are away', async () => {
  const [o, j, k] = [await fresh('po'), await fresh('pj'), await fresh('pk')], id = (n) => uid(`${n}-${tag}@dent.asu.edu.eg`)
  const p = await ok(o.rpc('create_party', { p_name: 'Mail club' })), code = (await ok(o.rpc('party_board', { p_party: p }))).code, joined = (u) => ok(service.rpc('server_party_joined', { p_party: p, p_user: u }))
  await ok(j.rpc('join_party', { p_code: code })); assert.deepEqual(await joined(id('pj')), { owner: id('po'), party: 'Mail club', by: 'pj' }); assert.equal(await joined(id('po')), null)
  const news = async () => (await ok(o.rpc('my_news'))).items.filter((x) => x.kind === 'party'); assert.deepEqual((await news()).map((x) => [x.title, x.url]), [['pj joined Mail club', `/parties/${p}`]], 'one line, and no unread message')
  assert.equal((await ok(o.rpc('my_parties')))[0].unread, 0); await ok(j.rpc('leave_party', { p_party: p })); await ok(j.rpc('join_party', { p_code: code })); assert.equal((await news()).length, 1, 'not again the same day')
  await ok(k.rpc('join_party', { p_code: code }))
  const say = (c, t) => ok(c.rpc('party_say', { p_party: p, p_body: t })), mails = async (m) => (await ok(service.rpc('server_message_emails', { p_message: m }))).map((x) => x.user), away = (n) => sql(`update public.profiles set last_seen_at = now() - interval '1 hour' where id = '${id(n)}'`), here = (n) => sql(`update public.profiles set last_seen_at = now() where id = '${id(n)}'`)
  for (const n of ['pj', 'pk']) here(n); const was = sql('select count(*) from public.party_members where mailed_at is not null')
  assert.deepEqual(await mails(await say(o, 'one')), [], 'everyone is here'); away('pj'); away('pk'); await ok(k.from('profiles').update({ tell_email: false }).eq('id', id('pk')))
  const two = await say(o, 'two'); assert.deepEqual(await mails(two), [id('pj')]); assert.deepEqual(await mails(two), []); assert.deepEqual(await mails(await say(o, 'three')), [], 'one until they read it')
  await ok(j.rpc('party_chat', { p_party: p })); assert.deepEqual(await mails(await say(o, 'four')), [], 'and one in six hours')
  sql(`update public.party_members set mailed_at = now() - interval '7 hours' where user_id = '${id('pj')}'`); const five = await say(o, 'five'); sql(`insert into public.devices (user_id, endpoint, p256dh, auth) values ('${id('pj')}', 'https://fcm.googleapis.com/fcm/send/${tag}pj', '${'B'.repeat(87)}', '${'a'.repeat(22)}')`); assert.deepEqual(await mails(five), [], 'their phone already told them'); sql(`delete from public.devices where user_id = '${id('pj')}'`)
  assert.deepEqual(await mails(five), [id('pj')]); assert.equal(Number(sql('select count(*) from public.party_members where mailed_at is not null')) - Number(was), 1)
  await ok(service.rpc('server_quiet', { p_user: id('pj') })); assert.equal(sql(`select tell_email from public.profiles where id = '${id('pj')}'`), 'f')
  for (const [f, a] of [['server_party_joined', { p_party: p, p_user: id('pj') }], ['server_message_emails', { p_message: five }], ['server_quiet', { p_user: id('po') }]]) await fails(owner.rpc(f, a))
})
test('parties on Home: this week, each question once, the busiest first', async () => {
  const [a, b] = [await fresh('ra'), await fresh('rb')], id = (n) => uid(`${n}-${tag}@dent.asu.edu.eg`), make = async (name) => { const p = await ok(a.rpc('create_party', { p_name: name })); await ok(b.rpc('join_party', { p_code: (await ok(a.rpc('party_board', { p_party: p }))).code })); return p }
  const c = await fresh('rc'), both = await make('Both'), alone = await ok(a.rpc('create_party', { p_name: 'Alone' })), ranks = (x) => ok(x.rpc('my_party_ranks')); assert.deepEqual(await ranks(c), [])
  const qs = []; for (let i = 0; i < 3; i++) { const q = await ok(owner.rpc('save_question', { p: mcq(800 + i) })), o = await ok(owner.from('options').select('id,is_correct').eq('question_id', q)); qs.push([q, o.find((x) => x.is_correct).id, o.find((x) => !x.is_correct).id]) }
  const play = async (x, n, marks) => { const s = sql(`with s as (insert into public.sessions (user_id, subject_id, mode) values ('${id(n)}', '${subject}', 'study') returning id) select id from s`); for (const [i, good] of marks) { sql(`insert into public.session_questions (session_id, question_id, position) values ('${s}', '${qs[i][0]}', ${i + 1})`); await ok(answer(x, s, qs[i][0], good ? qs[i][1] : qs[i][2])) } }
  await play(a, 'ra', [[0, 1], [1, 0]]); await play(a, 'ra', [[0, 1]]); await play(b, 'rb', [[0, 1], [1, 1], [2, 0]]); await ok(b.rpc('party_say', { p_party: both, p_body: 'hey' }))
  const r = await ranks(a); assert.deepEqual(r.map((x) => [x.id, x.unread]), [[both, 1], [alone, 0]]); assert.deepEqual(r[0].people, [{ place: 1, name: 'rb', me: false, correct: 2 }, { place: 2, name: 'ra', me: true, correct: 1 }])
  sql(`update public.attempts set day = day - 7 where user_id = '${id('rb')}'`); assert.deepEqual((await ranks(a))[0].people.map((x) => [x.name, x.correct]), [['ra', 1], ['rb', 0]], 'last week is over')
})
test('errors reach only the owner, once each', async () => {
  const say = (m, at = '/x') => s1.rpc('log_error', { p_message: m, p_detail: 'stack', p_path: at }), m = `boom ${tag}`
  sql('update public.errors set told_at = null'); assert.equal(await ok(say(m)), true); assert.equal(await ok(say(m)), false)
  assert.deepEqual(await ok(s1.from('errors').select()), []); const o = (await ok(owner.rpc('admin_overview'))).errors.find((e) => e.message === m); assert.equal(o.count, 2)
  await ok(owner.from('errors').update({ fixed: true }).eq('fingerprint', o.id)); assert.equal(await ok(say(m)), true, 'back after a fix')
  for (let i = 0; i < 45; i++) await ok(say(m)); assert.ok((await ok(owner.rpc('admin_overview'))).errors.find((e) => e.message === m).count < 45)
})
test('server functions refuse everyone but the server', async () => {
  for (const [f, a] of [['server_staff', { p_owners_only: true }], ['server_devices', { p_users: [] }], ['server_push_keys', {}], ['server_reminders', {}], ['server_lecture_fans', {}], ['server_drop_devices', { p_endpoints: [] }], ['server_message_audience', { p_message: 1 }], ['server_log_error', { p_message: 'x', p_detail: '', p_path: '' }]])
    for (const c of [s1, owner, createClient(URL_, ANON)]) await fails(c.rpc(f, a), /permission denied/)
  for (const t of ['devices', 'server_state', 'error_senders']) await fails(owner.from(t).select())
  assert.ok((await ok(service.rpc('server_staff', { p_owners_only: true }))).some((x) => x.email === E.owner))
})
test('devices, reminders and preferences', async () => {
  const c = await fresh('phone'), id = uid(`phone-${tag}@dent.asu.edu.eg`), e = `https://fcm.googleapis.com/fcm/send/${tag}`, add = (x) => c.rpc('add_device', { p_endpoint: x, p_p256dh: 'k', p_auth: 'a' })
  for (const bad of ['http://fcm.googleapis.com/x', 'https://evil.com/googleapis.com/', 'https://fcm.googleapis.com.evil.com/', 'https://127.0.0.1/']) await fails(add(bad))
  await ok(add(e)); assert.equal((await ok(service.rpc('server_devices', { p_users: [id] }))).length, 1)
  assert.ok((await ok(service.rpc('server_lecture_fans'))).includes(id)); await ok(c.from('profiles').update({ tell_lectures: false }).eq('id', id)); assert.ok(!(await ok(service.rpc('server_lecture_fans'))).includes(id))
  const s = await start(c, 'study', 5), q = (await ok(c.rpc('get_session', { p_session: s }))).questions.find((x) => x.options.length); await ok(answer(c, s, q.id, q.options[0].id))
  sql(`delete from public.server_state where key = 'reminders'`)
  const day = sql(`select (now() at time zone 'Africa/Cairo')::date`), at = (h) => ok(service.rpc('server_reminders', { p_now: `${day}T${h}:00:00 Africa/Cairo` }))
  assert.deepEqual(await at(12), []); const r = (await at(18)).find((x) => x.user === id); assert.deepEqual([r.left, r.open.id, r.open.answered, r.open.total], [9, s, 1, 5]); assert.deepEqual(await at(19), [], 'once a day')
  await ok(s1.rpc('remove_device', { p_endpoint: e })); assert.equal((await ok(service.rpc('server_devices', { p_users: [id] }))).length, 1); await ok(c.rpc('remove_device', { p_endpoint: e })); assert.equal((await ok(service.rpc('server_devices', { p_users: [id] }))).length, 0)
})
test('dates and overviews: students read, admins write', async () => {
  const e = await ok(owner.from('events').insert({ subject_id: subject, kind: 'exam', title: 'Final', day: '2030-01-01' }).select().single())
  assert.equal((await ok(s1.from('events').select().eq('id', e.id))).length, 1); await fails(s1.from('events').insert({ title: 'x', day: '2030-01-01' })); await ok(s1.from('events').delete().eq('id', e.id)); assert.equal((await ok(owner.from('events').select().eq('id', e.id))).length, 1)
  await ok(owner.from('subjects').update({ overview: 'About' }).eq('id', subject)); assert.equal((await ok(s1.from('subjects').select('overview').eq('id', subject).single())).overview, 'About')
})
test('deleting your own account removes it and hands the party over', async () => {
  const c = await fresh('leaver'), id = uid(`leaver-${tag}@dent.asu.edu.eg`), p = await ok(c.rpc('create_party', { p_name: 'Heirloom' }))
  await ok(s2.rpc('join_party', { p_code: (await ok(c.rpc('party_board', { p_party: p }))).code })); await ok(c.rpc('party_say', { p_party: p, p_body: 'bye' })); const s = await start(c, 'study', 2); assert.ok(s)
  await fails(owner.rpc('delete_me'), /owner cannot/); await ok(c.rpc('delete_me')); assert.equal(sql(`select (select count(*) from auth.users where id = '${id}') + (select count(*) from public.sessions where user_id = '${id}') + (select count(*) from public.party_messages where user_id = '${id}')`), '0')
  assert.equal((await ok(s2.rpc('party_board', { p_party: p }))).mine, true); await fails(c.rpc('my_stats'), /sign in/); await ok(s2.rpc('leave_party', { p_party: p }))
})
test('an admin can ban a student for some days, or delete them for good', async () => {
  const c = await fresh('rude'), mail = `rude-${tag}@dent.asu.edu.eg`, id = uid(mail), p = await ok(c.rpc('create_party', { p_name: 'Rude' }))
  await ok(s2.rpc('join_party', { p_code: (await ok(c.rpc('party_board', { p_party: p }))).code }))
  await fails(s1.rpc('admin_ban', { p_user: id, p_days: 3 }), /Admins only/); await fails(s1.rpc('admin_delete', { p_user: id }), /Admins only/); await fails(c.from('profiles').update({ banned_until: null }).eq('id', id))
  for (const f of ['admin_ban', 'admin_delete']) await fails(owner.rpc(f, { p_user: uid(E.owner), ...(f === 'admin_ban' && { p_days: 3 }) }), /This is an admin/)
  await fails(owner.rpc('admin_ban', { p_user: id, p_days: -1 }), /Choose between/); await ok(owner.rpc('admin_ban', { p_user: id, p_days: 3, p_reason: ' Spam ' }))
  await fails(c.rpc('my_stats'), /sign in/); assert.equal((await ok(c.from('subjects').select())).length, 0); await fails(c.rpc('delete_me'), /sign in/)
  const own = await ok(c.from('profiles').select('banned_until,ban_reason').eq('id', id).single()); assert.equal(own.ban_reason, 'Spam'); assert.ok(Math.abs(Date.parse(own.banned_until) - Date.now() - 3 * 864e5) < 6e4)
  sql(`update public.profiles set banned_until = now() - interval '1 second' where id = '${id}'`); await ok(c.rpc('my_stats')) // over by itself
  await ok(owner.rpc('admin_ban', { p_user: id, p_days: 9 })); await ok(owner.rpc('admin_ban', { p_user: id, p_days: 0 })); await ok(c.rpc('my_stats'))
  sql(`insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at) values (gen_random_uuid(), '${id}', 'sub-${tag}', '{"sub":"sub-${tag}"}', 'google', now(), now())`)
  await ok(owner.rpc('admin_delete', { p_user: id, p_reason: 'Again' })); assert.equal(sql(`select count(*) from auth.users where id = '${id}'`), '0'); assert.equal((await ok(s2.rpc('party_board', { p_party: p }))).mine, true); await ok(s2.rpc('leave_party', { p_party: p }))
  assert.throws(() => addUser(mail, 'Back'), /cusp_not_allowed/); assert.throws(() => addUser(`new-${tag}@gmail.com`, `x","sub":"sub-${tag}`, 'google'), /cusp_not_allowed/, 'the same Google account under a new email')
  assert.equal((await ok(s1.from('blocked').select())).length, 0); await ok(s1.from('blocked').delete().eq('email', mail)); assert.throws(() => addUser(mail, 'Back'), /cusp_not_allowed/)
  await ok(owner.from('blocked').delete().eq('email', mail)); addUser(mail, 'Back'); assert.equal(sql(`select solved from (select count(*) as solved from public.attempts where user_id = '${uid(mail)}') x`), '0')
})
test('only the owner sees every party and its members', async () => {
  const p = await ok(s1.rpc('create_party', { p_name: `All ${tag}` })); await ok(s2.rpc('join_party', { p_code: (await ok(s1.rpc('party_board', { p_party: p }))).code })); await ok(s1.rpc('party_say', { p_party: p, p_body: 'secret words' }))
  await fails(s1.rpc('owner_parties'), /Owners only/); const a = await fresh('padmin'); await ok(owner.from('access_list').insert({ email: `padmin-${tag}@dent.asu.edu.eg`, role: 'admin' })); await fails(a.rpc('owner_parties'), /Owners only/)
  const all = await ok(owner.rpc('owner_parties')), x = all.find((y) => y.id === p); assert.deepEqual(x.members.map((m) => m.name), ['Student One', 'Student Two']); assert.equal(x.owner, x.members[0].id); assert.equal(x.messages, 1); assert.doesNotMatch(JSON.stringify(all), /secret words/)
  await ok(s2.rpc('leave_party', { p_party: p })); await ok(s1.rpc('leave_party', { p_party: p })); assert.equal((await ok(owner.rpc('owner_parties'))).some((y) => y.id === p), false)
})
test('each class sees the subjects of its year, and moves up in September', async () => {
  const y = (c, d) => Number(sql(`select private.study_year(${c}, '${d}')`)); assert.deepEqual([y(2030, '2026-12-31'), y(2031, '2026-12-31'), y(2030, '2027-08-31'), y(2030, '2027-09-01'), y(2031, '2027-09-01'), y(2032, '2027-09-01')], [2, 1, 2, 3, 2, 1])
  for (const [c, d] of [[2030, '2026-12-31'], [2031, '2027-08-31'], [2031, '2027-09-01'], [2030, '2031-01-01']]) assert.equal(studyYear(c, d) ?? 'out', y(c, d) > 5 ? 'out' : y(c, d)); assert.equal(classIn(2, '2026-12-31'), 2030)
  const c = await fresh('fresher'), id = uid(`fresher-${tag}@dent.asu.edu.eg`), now = Number(sql(`select private.study_year(0, (now() at time zone 'Africa/Cairo')::date)`)), be = (year) => ok(c.from('profiles').update({ class_of: now - year }).eq('id', id))
  const one = (await ok(owner.from('subjects').insert({ name: `First ${tag}`, year: 1 }).select().single())).id, two = (await ok(owner.from('subjects').insert({ name: `Second ${tag}`, year: 2 }).select().single())).id
  for (const s of [one, two]) await ok(owner.rpc('save_question', { p: { ...mcq(1), subject_id: s } }))
  const sees = async () => { const n = (await ok(c.rpc('my_stats'))).subjects.map((s) => s.id); return [n.includes(one), n.includes(two), n.includes(subject)] }, pool = (s) => ok(c.rpc('count_pool', { p_subject: s, p_topics: [], p_filter: 'all' }))
  assert.deepEqual(await sees(), [true, true, true], 'no class yet: everything'); const all = await pool(null)
  await be(1); assert.deepEqual(await sees(), [true, false, true]); const y1 = await pool(null); await be(2); assert.deepEqual(await sees(), [false, true, true]); const y2 = await pool(null)
  assert.ok(y1 < all && y2 < all); assert.equal(await pool(one), 1, 'a subject chosen by name still opens'); await be(6); assert.deepEqual(await sees(), [true, true, true], 'graduated: everything')
  await fails(c.from('profiles').update({ class_of: 1999 }).eq('id', id)); await ok(c.from('profiles').update({ class_of: 2031 }).eq('id', uid(E.s1))); assert.equal(sql(`select class_of is null from public.profiles where email = '${E.s1}'`), 't', 'not someone else'); await fails(c.from('subjects').update({ year: 3 }).eq('id', one).select().single())
  await be(1); await ok(c.rpc('add_device', { p_endpoint: `https://fcm.googleapis.com/fcm/send/c${tag}`, p_p256dh: 'k'.repeat(87), p_auth: 'a'.repeat(22) }))
  const fans = async (p_year) => (await ok(service.rpc('server_lecture_fans', p_year ? { p_year } : {}))).includes(id); assert.deepEqual([await fans(), await fans(1), await fans(2)], [true, true, false])
})
test('someone repeating sees only the subjects they failed', async () => {
  const c = await fresh('again'), id = uid(`again-${tag}@dent.asu.edu.eg`), now = Number(sql(`select private.study_year(0, (now() at time zone 'Africa/Cairo')::date)`)), set = (x) => ok(c.from('profiles').update(x).eq('id', id))
  const mk = async (n, year) => { const s = (await ok(owner.from('subjects').insert({ name: `${n} ${tag}`, year }).select().single())).id; await ok(owner.rpc('save_question', { p: { ...mcq(1), subject_id: s } })); return s }
  const a = await mk('A3', 3), b = await mk('B3', 3), d = await mk('D4', 4), pool = (s) => ok(c.rpc('count_pool', { p_subject: s, p_topics: [], p_filter: 'all' }))
  const all = await ok(owner.from('subjects').select('*')), sees = async (me) => { const n = (await ok(c.rpc('my_stats'))).subjects.map((s) => s.id); assert.deepEqual([...n].sort(), mySubjects(me, all).map((s) => s.id).sort(), 'the page and the database agree'); return [a, b, d].map((x) => n.includes(x)) }
  let me = { class_of: now - 3, class_checked: 3, only_subjects: null }; await set(me); assert.deepEqual(await sees(me), [true, true, false]); const whole = await pool(null)
  me = { ...me, only_subjects: [a] }; await set(me); assert.deepEqual(await sees(me), [true, false, false]); assert.ok(await pool(null) < whole)
  me = { ...me, class_of: now - 4 }; await set(me); assert.deepEqual(await sees(me), [false, false, true], 'moved up: the choice is over')
  me = { class_of: now - 3, class_checked: 3, only_subjects: [d] }; await set(me); assert.deepEqual(await sees(me), [true, true, false], 'nothing chosen from this year: all of it')
  await fails(c.from('profiles').update({ only_subjects: [] }).eq('id', id))
})
const right = (q) => sql(`select id from public.options where question_id = '${q}' and is_correct limit 1`)
const mcqs = (c, mode, n, minutes = null) => ok(c.rpc('start_session', { p_subject: subject, p_topics: [], p_mode: mode, p_count: n, p_filter: 'all', p_minutes: minutes, p_kind: 'mcq' }))
test('badges are kept, secrets stay secret, and the news reaches the right people', async () => {
  const mail = `bdg-${tag}@dent.asu.edu.eg`, c = await fresh('bdg'), id = uid(mail), by = async () => Object.fromEntries((await ok(c.rpc('my_badges'))).map((b) => [b.id, b])), news = () => ok(c.rpc('my_news'))
  let b = await by(); assert.equal(Object.keys(b).length, 21); assert.equal(Object.values(b).filter((x) => x.won).length, 0)
  assert.ok(b['secret-21'] && !b['night-owl']); assert.doesNotMatch(JSON.stringify(b), /midnight|night-owl|Flawless/, 'a secret does not give itself away')
  assert.equal((await news()).items.filter((x) => x.kind === 'badge').length, 0)
  const sid = await mcqs(c, 'study', 10), qs = (await ok(c.rpc('get_session', { p_session: sid }))).questions
  for (const q of qs) await ok(answer(c, sid, q.id, right(q.id)))
  b = await by(); assert.ok(b.first.won && b.first.fresh); assert.equal(b['solved-100'].have, 10)
  let n = await news(); assert.deepEqual(n.items.filter((x) => x.kind === 'badge').map((x) => x.title), ['You won a badge: First question'])
  await by(); assert.equal((await news()).items.filter((x) => x.kind === 'badge').length, 1, 'told once')
  await ok(c.rpc('badges_seen')); assert.equal((await by()).first.fresh, false)
  // the clock in Cairo, whatever the season
  sql(`update public.attempts set created_at = (date '2026-12-20' + time '01:30' + (row_number * interval '1 second')) at time zone 'Africa/Cairo' from (select id as i, row_number() over () from public.attempts where user_id = '${id}') z where id = z.i`)
  b = await by(); assert.ok(b['night-owl'].won && b['night-owl'].secret && !b['early-bird'])
  sql(`update public.attempts set created_at = created_at + interval '4 hours' where user_id = '${id}'`); b = await by(); assert.ok(b['early-bird'].won && b['night-owl'].won, 'what is won stays won')
  sql(`update public.attempts set day = day - 9 where id in (select id from public.attempts where user_id = '${id}' limit 1)`); assert.ok((await by()).comeback.won)
  // a report that was checked
  await ok(c.rpc('report_question', { p_question: qs[0].id, p_note: 'typo here' })); assert.ok(!(await by())['eagle-eye'])
  await ok(owner.from('reports').update({ resolved: true }).eq('user_id', id)); assert.ok((await by())['eagle-eye'].won)
  n = await news(); assert.equal(n.items.filter((x) => x.kind === 'report').length, 1); assert.ok(n.fresh >= 4)
  await ok(c.rpc('news_seen')); assert.equal((await news()).fresh, 0)
  // a party of five, and its messages
  const p = await ok(c.rpc('create_party', { p_name: `Five ${tag}` })), code = sql(`select code from public.parties where name = 'Five ${tag}'`), friends = await Promise.all(['f1', 'f2', 'f3', 'f4'].map((x) => fresh(`${x}`)))
  for (const f of friends.slice(0, 3)) await ok(f.rpc('join_party', { p_code: code })); assert.ok(!(await by()).party)
  await ok(friends[3].rpc('join_party', { p_code: code })); assert.ok((await by()).party.won)
  const party = sql(`select id from public.parties where name = 'Five ${tag}'`); await ok(friends[0].rpc('party_say', { p_party: party, p_body: 'hi' })); await ok(friends[1].rpc('party_say', { p_party: party, p_body: 'yo' }))
  assert.equal((await news()).items.find((x) => x.id.startsWith('p')).body, '2 new messages'); await ok(c.rpc('party_chat', { p_party: party })); assert.ok(!(await news()).items.some((x) => x.id.startsWith('p')))
  // announcements: everyone, one year, and gone again
  const now = Number(sql(`select private.study_year(0, (now() at time zone 'Africa/Cairo')::date)`)); await ok(c.from('profiles').update({ class_of: now - 3 }).eq('id', id))
  for (const [t, y] of [['All', null], ['Three', 3], ['Four', 4]]) await ok(owner.rpc('announce', { p_title: `${t} ${tag}`, p_body: '', p_url: '/home', p_year: y }))
  const mine = async () => (await news()).items.filter((x) => x.kind === 'news' && x.title.endsWith(tag)).map((x) => x.title.split(' ')[0]).sort()
  assert.deepEqual(await mine(), ['All', 'Three']); await fails(c.rpc('announce', { p_title: 'x', p_body: '', p_url: '/home' }), /Admins only/); await fails(c.rpc('unannounce', { p_id: 1 }), /Admins only/)
  await fails(owner.rpc('announce', { p_title: 'x', p_body: '', p_url: 'https://evil.example' })); await fails(owner.rpc('announce', { p_title: 'x', p_body: '', p_url: '//evil.example' }))
  for (const t of ['All', 'Three', 'Four']) await ok(owner.rpc('unannounce', { p_id: Number(sql(`select id from public.notices where title = '${t} ${tag}'`)) })); assert.deepEqual(await mine(), [])
  for (const t of ['notices', 'user_badges']) await fails(c.from(t).select()); void p
})
test('an exam without a mistake, and the day before an exam', async () => {
  const c = await fresh('exm'), id = uid(`exm-${tag}@dent.asu.edu.eg`), has = async (x) => Boolean((await ok(c.rpc('my_badges'))).find((b) => b.id === x)?.won)
  const more = []; for (let i = 0; i < 20; i++) more.push(await ok(owner.rpc('save_question', { p: mcq(100 + i) })))
  const sid = await mcqs(c, 'exam', 30, 30), qs = (await ok(c.rpc('get_session', { p_session: sid }))).questions; assert.ok(qs.length >= 30)
  for (const q of qs) await ok(answer(c, sid, q.id, right(q.id)))
  assert.ok(!await has('flawless') && !await has('on-fire'), 'a running exam gives nothing away')
  await ok(c.rpc('finish_session', { p_session: sid })); assert.ok(await has('flawless') && await has('on-fire')); assert.ok(!await has('exam-eve'))
  sql(`insert into public.events (subject_id, kind, title, day) select '${subject}', 'exam', 'Eve ${tag}', day + 1 from public.attempts where user_id = '${id}' limit 1`); assert.ok(await has('exam-eve'))
  sql(`delete from public.events where title = 'Eve ${tag}'`); await Promise.all(more.map((q) => owner.rpc('delete_question', { p_question: q })))
})
test('admins see how a question went and who answered it; students do not', async () => {
  const a = await fresh('qa'), b = await fresh('qb'), q = await ok(owner.rpc('save_question', { p: mcq(900) })), opts = await ok(owner.from('options').select('id,is_correct').eq('question_id', q).order('position')), yes = opts.find((o) => o.is_correct).id, no = opts.find((o) => !o.is_correct).id
  const nums = () => ok(owner.rpc('question_numbers', { p_question: q })); assert.equal((await nums()).solved, 0)
  const one = async (c, mode, o) => { const s = sql(`with s as (insert into public.sessions (user_id, subject_id, mode) values ('${(await c.auth.getUser()).data.user.id}', '${subject}', '${mode}') returning id) select id from s`); sql(`insert into public.session_questions (session_id, question_id, position) values ('${s}', '${q}', 1)`); await ok(answer(c, s, q, o)); return s }
  await one(a, 'study', yes); await one(a, 'study', yes); await one(b, 'study', no); const exam = await one(b, 'exam', yes)
  let n = await nums(); assert.deepEqual([n.solved, n.people, n.graded, n.correct, n.avg_ms], [4, 2, 3, 2, 1200]); assert.deepEqual(n.picks.map((p) => p.n), [1, 3, 0])
  const row = (c) => ok(c.from('questions').select('id,times_solved,percent_right').eq('id', q)), cols = (await row(owner))[0]; assert.deepEqual([cols.times_solved, cols.percent_right], [4, 67]); assert.deepEqual(await row(a), [])
  const top = await ok(owner.from('questions').select('times_solved').eq('subject_id', subject).order('times_solved', { ascending: false })); assert.deepEqual(top.map((x) => x.times_solved), top.map((x) => x.times_solved).sort((x, y) => y - x))
  await ok(b.rpc('finish_session', { p_session: exam })); n = await nums(); assert.deepEqual([n.graded, n.correct], [4, 3])
  const who = await ok(owner.rpc('question_people', { p_question: q })); assert.deepEqual(who.map((r) => [r.name, Number(r.score), r.pick]), [['qb', 1, 2], ['qb', 0, 1], ['qa', 1, 2], ['qa', 1, 2]])
  await fails(a.rpc('question_numbers', { p_question: q }), /Admins only/); await fails(a.rpc('question_people', { p_question: q }), /Admins only/)
})
test('the weekly board: first answers count, ties go to the better share, names can be hidden', async () => {
  const people = {}; for (const k of ['ba', 'bb', 'bc', 'bd']) people[k] = { c: await fresh(k), id: uid(`${k}-${tag}@dent.asu.edu.eg`) }
  const qs = []; for (let i = 0; i < 6; i++) { const q = await ok(owner.rpc('save_question', { p: mcq(700 + i) })); const o = await ok(owner.from('options').select('id,is_correct').eq('question_id', q)); qs.push({ q, yes: o.find((x) => x.is_correct).id, no: o.find((x) => !x.is_correct).id }) }
  const play = async (k, marks) => { const { c, id } = people[k], s = sql(`with s as (insert into public.sessions (user_id, subject_id, mode) values ('${id}', '${subject}', 'study') returning id) select id from s`); for (const [i, good] of marks) { sql(`insert into public.session_questions (session_id, question_id, position) values ('${s}', '${qs[i].q}', ${i + 1})`); await ok(answer(c, s, qs[i].q, good ? qs[i].yes : qs[i].no)) } }
  const ids = Object.values(people).map((p) => `'${p.id}'`).join(), rank = (week) => sql(`select string_agg(p.full_name || ':' || r.correct || '/' || r.answered, ' ' order by r.place) from private.week_rank(${week}) r join public.profiles p on p.id = r.user_id where p.id in (${ids})`), now = `private.week_of((now() at time zone 'Africa/Cairo')::date)`
  assert.equal(sql(`select string_agg(private.week_of(d::date)::text, ' ') from unnest(array['2027-01-01', '2027-01-02', '2027-01-08', '2027-01-09']) d`), '2026-12-26 2027-01-02 2027-01-02 2027-01-09')
  await play('ba', [[0, 1], [1, 1], [2, 0]]); await play('bb', [[0, 1], [1, 1]]); await play('bc', [[0, 1], [1, 1], [2, 1]]); await play('bd', [[0, 0]])
  assert.equal(rank(now), 'bc:3/3 bb:2/2 ba:2/3', 'bb beats ba with the same number; nobody is there without a right answer')
  await play('bd', [[0, 1]]); await play('bb', [[0, 1]]); assert.equal(rank(now), 'bc:3/3 bb:2/2 ba:2/3', 'a second try adds nothing')
  sql(`update public.profiles set role = 'admin' where id = '${people.bc.id}'`); assert.equal(rank(now), 'bb:2/2 ba:2/3', 'admins are not ranked'); sql(`update public.profiles set role = 'student' where id = '${people.bc.id}'`)
  // as if it were last week, with nobody else in it
  const from = sql(`select value from public.server_state where key = 'board_from'`), closed = sql(`select value from public.server_state where key = 'board_closed'`)
  try {
    sql(`update public.server_state set value = to_jsonb((${now} - 14)::text) where key = 'board_from'; delete from public.server_state where key = 'board_closed'; delete from public.board_places where week = ${now} - 7; update public.attempts set day = ${now} - 7 where user_id in (${ids}); update public.attempts set day = day - 21 where user_id not in (${ids}) and day >= ${now} - 7 and day < ${now}`)
    const nick = sql(`select nickname from public.profiles where id = '${people.bb.id}'`); assert.match(nick, /^[A-Z][a-z]+( [A-Z][a-z]+){1,2}$/); await fails(people.bb.c.from('profiles').update({ nickname: 'Rude Word' }).eq('id', people.bb.id))
    await ok(people.bb.c.from('profiles').update({ show_name: false, board_asked: true }).eq('id', people.bb.id)); for (const k of ['ba', 'bc']) await ok(people[k].c.from('profiles').update({ show_name: true, board_asked: true }).eq('id', people[k].id))
    const boards = await Promise.all(Object.values(people).map((p) => ok(p.c.rpc('week_board')))); let b = boards[0]; if (!b.last.length) b = await ok(people.ba.c.rpc('week_board'))
    assert.deepEqual(b.last.map((x) => [x.place, x.name, x.correct, x.me]), [[1, 'bc', 3, false], [2, nick, 2, false], [3, 'ba', 2, true]]); assert.doesNotMatch(JSON.stringify(b), new RegExp(people.bb.id), 'no ids')
    const news = (await ok(people.bc.c.rpc('my_news'))).items.filter((x) => /finished/.test(x.title)); assert.deepEqual(news.map((x) => x.title), ['You finished 1st last week'], 'told once')
    assert.ok((await ok(people.bb.c.rpc('my_badges'))).find((x) => x.id === 'podium')?.won); assert.ok(!(await ok(people.bd.c.rpc('my_badges'))).some((x) => x.id === 'podium'))
    // this week: only bd, who has not chosen
    sql(`update public.attempts set day = day - 21 where user_id not in (${ids}) and day >= ${now}`)
    sql(`update public.attempts set day = ${now}, is_correct = true where user_id = '${people.bd.id}'`); const ask = () => ok(people.bd.c.rpc('board_ask')), q1 = await ask(); assert.deepEqual([q1.place, q1.name], [1, 'bd']); assert.equal((await ok(people.ba.c.rpc('week_board'))).top[0].name, q1.nickname, 'a nickname until they choose')
    const next = await ok(people.bd.c.rpc('new_nickname')); assert.notEqual(next, q1.nickname); await ok(people.bd.c.from('profiles').update({ board_asked: true }).eq('id', people.bd.id)); assert.equal(await ask(), null); assert.equal((await ok(people.ba.c.rpc('week_board'))).top[0].name, 'bd'); assert.equal(await ok(people.ba.c.rpc('board_ask')), null)
    sql(`update public.server_state set value = to_jsonb((${now} + 7)::text) where key = 'board_from'`); b = await ok(people.ba.c.rpc('week_board')); assert.ok(b.starts && !b.top.length, 'quiet before the first week')
  } finally { sql(`update public.server_state set value = '${from}' where key = 'board_from'; delete from public.server_state where key = 'board_closed'`); if (closed) sql(`insert into public.server_state values ('board_closed', '${closed}')`) }
  for (const t of ['board_places']) await fails(people.ba.c.from(t).select())
})
test('an import can be drafted, archived, published and deleted as one', async () => {
  const rows = [{ type: 'mcq', topic: 'Lec. 9 Batch: B', stem: 'Batch 1', options: [{ body: 'a', is_correct: true }, { body: 'b' }] }, { type: 'enumerate', topic: 'Lec. 9 Batch: A', stem: 'Batch 2', model_answer: 'x' }, { type: 'mcq', topic: 'Lec. 9 Batch: B', stem: 'Batch 3', options: [{ body: 'a', is_correct: true }, { body: 'b' }] }]
  assert.equal(await ok(owner.rpc('import_questions', { p_subject: subject, p_status: 'published', p_rows: rows })), 3)
  const last = async () => (await ok(owner.rpc('import_history', { p_limit: 1 })))[0], n = (b) => [b.published, b.draft, b.archived], to = (x) => ok(owner.rpc('change_import', { p_import: b.id, p_to: x }))
  const b = await last(); assert.deepEqual([b.total, b.topics, b.subject_id, b.by, ...n(b)], [3, ['Lec. 9 Batch: B', 'Lec. 9 Batch: A'], subject, 'Owner', 3, 0, 0])
  assert.deepEqual(await to('draft'), { changed: 3, kept: 0 }); assert.deepEqual(n(await last()), [0, 3, 0])
  sql(`update public.questions set model_answer = '' where stem = 'Batch 2' and import_id = '${b.id}'`); assert.deepEqual(await to('published'), { changed: 2, kept: 1 })
  sql(`update public.questions set status = 'archived' where stem = 'Batch 2' and import_id = '${b.id}'`); await to('draft'); assert.deepEqual(n(await last()), [0, 2, 1], 'one put away by hand stays away')
  await to('archived'); assert.deepEqual(n(await last()), [0, 0, 3]); await to('draft'); assert.deepEqual(n(await last()), [0, 3, 0]); await to('published')
  for (const x of ['import_history', 'change_import']) await fails(s1.rpc(x, x === 'import_history' ? {} : { p_import: b.id, p_to: 'deleted' }), /Admins only/)
  await fails(s1.from('imports').select()); await fails(owner.rpc('change_import', { p_import: b.id, p_to: 'gone' }), /Unknown/)
  const topic = sql(`select topic_id from public.questions where stem = 'Batch 1' and import_id = '${b.id}'`); await ok(s1.rpc('start_session', { p_subject: subject, p_topics: [topic], p_mode: 'study', p_count: 1, p_filter: 'all', p_minutes: null }))
  assert.deepEqual(await to('deleted'), { changed: 2, kept: 1 }); const d = await last(); assert.deepEqual([d.total, ...n(d), d.solved], [3, 0, 0, 1, 1])
})
