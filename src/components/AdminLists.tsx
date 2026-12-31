'use client'
import { useRouter } from 'next/navigation'
import { type FormEvent, useState } from 'react'
import { browser } from '@/lib/supabase/client'
import { dayName } from '@/lib/format'
import { YEARS } from '@/lib/year'
import { byLecture, byTitle } from '@/lib/lectures'
import type { Event, Subject, Topic } from '@/lib/types'
import { useView } from '@/lib/useView'
import { Box } from './ui'
import { ViewSwitch } from './ViewSwitch'

type Result = PromiseLike<{ error: { message: string; code?: string } | null }>
function useRun() {
  const router = useRouter()
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async (p: Result) => {
    setBusy(true); setErr('')
    const { error } = await p
    setBusy(false)
    if (error) setErr(error.code === '23505' ? 'That one already exists.' : error.code === '23503' ? 'It still has questions. Move or delete them first.' : error.message)
    else router.refresh()
    return !error
  }
  return { run, err, busy }
}
export function ResolveReport({ id }: { id: string }) {
  const { run, busy } = useRun()
  return <button type="button" className="btn sm" disabled={busy} onClick={() => run(browser().then((db) => db.from('reports').update({ resolved: true }).eq('id', id)))}>Mark as fixed</button>
}
export function FixError({ id }: { id: string }) {
  const { run, busy } = useRun()
  return <button type="button" className="btn sm" disabled={busy} onClick={() => run(browser().then((db) => db.from('errors').update({ fixed: true }).eq('fingerprint', id)))}>Mark as fixed</button>
}
export function AdminForm() {
  const { run, err, busy } = useRun()
  const [v, setV] = useState('')
  return <form className="stack" onSubmit={async (e) => { e.preventDefault(); if (await run(browser().then((db) => db.from('access_list').insert({ email: v.trim().toLowerCase(), role: 'admin' })))) setV('') }}>
    <label className="lbl">Make someone an admin<small>A Gmail address works too. They sign in with Google.</small><input className="field" type="email" required value={v} onChange={(e) => setV(e.target.value)} /></label>
    {err && <p className="err" role="alert">{err}</p>}<div><button className="btn hot" disabled={busy}>Add admin</button></div></form>
}
export function Sure({ children, onYes, label, disabled }: { children: string; onYes: () => void; label: string; disabled?: boolean }) {
  const [sure, setSure] = useState(false)
  return <button type="button" className={`btn sm${sure ? ' warn' : ''}`} disabled={disabled} aria-label={sure ? `Really ${label}?` : label} onBlur={() => setSure(false)} onClick={() => { if (sure) { setSure(false); onYes() } else setSure(true) }}>{sure ? 'Sure?' : children}</button>
}
export function RemoveAdmin({ email }: { email: string }) {
  const { run, err } = useRun()
  return <><Sure label={`remove ${email}`} onYes={() => run(browser().then((db) => db.from('access_list').delete().eq('email', email)))}>Remove</Sure>{err && <p className="err">{err}</p>}</>
}
export function Unblock({ email }: { email: string }) {
  const { run, err } = useRun()
  return <><Sure label={`allow ${email} to join again`} onYes={() => run(browser().then((db) => db.from('blocked').delete().eq('email', email)))}>Allow again</Sure>{err && <p className="err">{err}</p>}</>
}
function Item({ table, item, run }: { table: 'subjects' | 'topics'; item: Subject | Topic; run: (p: Result) => Promise<boolean> }) {
  const [name, setName] = useState(item.name)
  const save = () => { if (name.trim() && name.trim() !== item.name) void run(browser().then((db) => db.from(table).update({ name: name.trim() }).eq('id', item.id))); else setName(item.name) }
  return <input className="field" style={{ flex: '1 1 180px', width: 'auto' }} aria-label={`Rename ${item.name}`} maxLength={table === 'subjects' ? 80 : 120} value={name} onChange={(e) => setName(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
}
function Add({ label, onAdd }: { label: string; onAdd: (name: string) => Promise<boolean> }) {
  const [v, setV] = useState('')
  return <form className="row" onSubmit={async (e: FormEvent) => { e.preventDefault(); if (v.trim() && await onAdd(v.trim())) setV('') }}><input className="field" style={{ flex: '1 1 180px', width: 'auto' }} aria-label={label} placeholder={label} maxLength={label === 'New topic' ? 120 : 80} value={v} onChange={(e) => setV(e.target.value)} /><button className="btn sm">Add</button></form>
}
type Run = (p: Result) => Promise<boolean>
function YearOf({ s, run }: { s: Subject; run: Run }) {
  return <label className="lbl">Year<small>Only students in this year see it.</small><select className="field" value={s.year ?? ''} onChange={(e) => void run(browser().then((db) => db.from('subjects').update({ year: Number(e.target.value) || null }).eq('id', s.id)))}><option value="">Every year</option>{YEARS.map((y) => <option key={y} value={y}>Year {y}</option>)}</select></label>
}
function Overview({ s, run }: { s: Subject; run: Run }) {
  const [v, setV] = useState(s.overview ?? '')
  return <label className="lbl">Overview<small>What the course covers. Students see it on the course page.</small><textarea className="field" rows={3} maxLength={4000} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => { if (v.trim() !== (s.overview ?? '')) void run(browser().then((db) => db.from('subjects').update({ overview: v.trim() }).eq('id', s.id))) }} /></label>
}
/** Exams, coming lectures and other dates of one course, or of all of them. */
function Dates({ subject, events, run }: { subject: string | null; events: Event[]; run: Run }) {
  const [title, setTitle] = useState(''), [day, setDay] = useState(''), [kind, setKind] = useState<Event['kind']>('lecture')
  const mine = events.filter((e) => e.subject_id === subject)
  return <div className="stack">
    <h3>Plan</h3>
    {mine.map((e) => <div className="row" key={e.id}><span style={{ flex: '1 1 180px' }}><b>{dayName(e.day, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</b> {e.title} {e.kind === 'exam' && <span className="tag gold">Exam</span>}</span><Sure label={`delete ${e.title}`} onYes={() => run(browser().then((db) => db.from('events').delete().eq('id', e.id)))}>Delete</Sure></div>)}
    <form className="row" onSubmit={async (e) => { e.preventDefault(); if (title.trim() && day && await run(browser().then((db) => db.from('events').insert({ subject_id: subject, kind, title: title.trim(), day })))) setTitle('') }}>
      <input className="field" style={{ flex: '2 1 180px', width: 'auto' }} aria-label="What happens" placeholder="Lecture 13: Diabetes" maxLength={120} required value={title} onChange={(e) => setTitle(e.target.value)} />
      <input className="field" style={{ flex: '1 1 150px', width: 'auto' }} type="date" aria-label="Day" required value={day} onChange={(e) => setDay(e.target.value)} />
      <select className="field" style={{ flex: '1 1 110px', width: 'auto' }} aria-label="Kind" value={kind} onChange={(e) => setKind(e.target.value as Event['kind'])}><option value="lecture">Lecture</option><option value="exam">Exam</option><option value="other">Other</option></select>
      <button className="btn sm">Add</button>
    </form>
  </div>
}
function Topics({ s, run }: { s: Subject; run: Run }) {
  const [view] = useView()
  const row = (t: Topic) => <div className="row" key={t.id}><Item key={t.name} table="topics" item={t} run={run} /><Sure label={`delete ${t.name}`} onYes={() => run(browser().then((db) => db.from('topics').delete().eq('id', t.id)))}>Delete</Sure></div>
  const all = byLecture(s.topics)
  return <div className="stack">
    <h3>{view === 'lecture' ? 'Lectures' : 'Topics'}</h3>
    {view === 'lecture' ? all.map((l) => <details className="fold" key={l.key} open={!l.key}><summary><b>{l.label}</b> <span className="soft">{[l.titles.join(', '), `${l.topics.length} ${l.topics.length === 1 ? 'topic' : 'topics'}`].filter(Boolean).join(', ')}</span></summary><div className="stack">{l.topics.map(row)}</div></details>)
      : all.flatMap((l) => byTitle(l).flatMap((g) => g.topics)).map(row)}
    <Add label="New topic" onAdd={(name) => run(browser().then((db) => db.from('topics').insert({ subject_id: s.id, name, position: Math.max(0, ...s.topics.map((t) => t.position)) + 1 })))} />
    <p className="hint">Start a name with its lecture, as in “Lec. 4 Anticholinergics: Atropine”, and it goes under Lecture 4 by itself.</p>
  </div>
}
export function SubjectList({ subjects, events }: { subjects: Subject[]; events: Event[] | null }) {
  const { run, err } = useRun()
  const years = subjects.some((s) => s.year !== undefined) // false until migration 0006 has run
  const [show, setShow] = useState<number | null>(null), list = show === null ? subjects : subjects.filter((s) => (s.year ?? 0) === show)
  return <div className="stack lg">
    {years && <div className="chips" role="radiogroup" aria-label="Year">{[[null, 'All'], ...YEARS.filter((y) => subjects.some((s) => s.year === y)).map((y) => [y, `Year ${y}`]), ...(subjects.some((s) => !s.year) ? [[0, 'Every year']] : [])].map(([v, t]) => <label className="chip" key={String(v)}><input type="radio" name="year" checked={show === v} onChange={() => setShow(v as number | null)} />{t}</label>)}</div>}
    <div className="row"><p>Click a name to change it. Changes save when you leave the box.</p><span className="push"><ViewSwitch /></span></div>
    {err && <p className="err" role="alert">{err}</p>}
    <div className="grid2">{list.map((s) => <Box className="stack" key={s.id}>
      <div className="row"><Item key={s.name} table="subjects" item={s} run={run} /><button type="button" className="btn sm" onClick={() => run(browser().then((db) => db.from('subjects').update({ visible: !s.visible }).eq('id', s.id)))}>{s.visible ? 'Hide' : 'Show'}</button><Sure label={`delete ${s.name}`} onYes={() => run(browser().then((db) => db.from('subjects').delete().eq('id', s.id)))}>Delete</Sure></div>
      {!s.visible && <p><span className="tag gold">Hidden from students</span></p>}
      {years && <YearOf s={s} run={run} />}
      {events && <><Overview key={s.overview} s={s} run={run} /><Dates subject={s.id} events={events} run={run} /></>}
      <Topics s={s} run={run} />
    </Box>)}
      {events && <Box className="stack"><h2>Dates for everyone</h2><p className="soft">Holidays, registration and anything else that isn’t one course.</p><Dates subject={null} events={events} run={run} /></Box>}
    </div>
    <Box className="stack"><h2>New subject{show ? ` in year ${show}` : ''}</h2><Add label="Subject name" onAdd={(name) => run(browser().then((db) => db.from('subjects').insert({ name, position: Math.max(0, ...subjects.map((s) => s.position)) + 1, ...(years && show && { year: show }) })))} /></Box>
  </div>
}
