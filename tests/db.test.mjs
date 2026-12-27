import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'
import { ANON, URL_, addUser, signIn, sql } from './local.mjs'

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
