'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { plural } from '@/lib/format'
import { byLecture, byTitle, readName } from '@/lib/lectures'
import { browser } from '@/lib/supabase/client'
import type { Mode, Subject, Topic } from '@/lib/types'
import { useView } from '@/lib/useView'
import { Box } from './ui'
import { ViewSwitch } from './ViewSwitch'

const FILTERS: [string, string][] = [['all', 'Everything'], ['new', 'New to me'], ['wrong', 'Got wrong last time'], ['flagged', 'Flagged']]
const KINDS = [['', 'All types'], ['mcq', 'Multiple choice'], ['written', 'Written']] as const
const COUNTS = [10, 20, 40, 60, 100]

function Chips<T extends string | number>({ name, legend, value, set, items }: { name: string; legend: string; value: T; set: (v: T) => void; items: readonly (readonly [T, string])[] }) {
  return <fieldset><legend>{legend}</legend><div className="chips">{items.map(([v, t]) => <label className="chip" key={v}><input type="radio" name={name} checked={value === v} onChange={() => set(v)} />{t}</label>)}</div></fieldset>
}
/** Lectures as one chip each, or every topic under its lecture. The choice is the same either way: a list of topics. */
function Topics({ topics, picked, set }: { topics: Topic[]; picked: string[]; set: (p: string[]) => void }) {
  const [view] = useView()
  const flip = (ids: string[], on: boolean) => set(on ? [...new Set([...picked, ...ids])] : picked.filter((x) => !ids.includes(x)))
  const one = (t: Topic, name: string) => <label className="chip" key={t.id}><input type="checkbox" checked={picked.includes(t.id)} onChange={(e) => flip([t.id], e.target.checked)} />{name}</label>
  const all = byLecture(topics)
  return <fieldset>
    <legend>{view === 'lecture' ? 'Lectures' : 'Topics'} <span className="hint">(leave empty for all of them)</span></legend>
    <div style={{ marginBottom: 14 }}><ViewSwitch /></div>
    {view === 'lecture' ? <div className="chips">{all.map((l) => {
      if (!l.key) return l.topics.map((t) => one(t, t.name))
      const ids = l.topics.map((t) => t.id), n = ids.filter((x) => picked.includes(x)).length
      return <label className={`chip two${n && n < ids.length ? ' part' : ''}`} key={l.key}><input type="checkbox" checked={n === ids.length} onChange={(e) => flip(ids, e.target.checked)} /><b>{l.label}</b>{l.titles.length > 0 && <small>{l.titles.join(', ')}</small>}</label>
    })}</div>
      : <div className="stack">{all.flatMap((l) => byTitle(l).map((g) => <div key={`${l.key}/${g.title}`}><p className="small soft" style={{ marginBottom: 8 }}>{l.key ? `${l.label}${g.title ? `: ${g.title}` : ''}` : l.label}</p><div className="chips">{g.topics.map((t) => one(t, readName(t.name).sub))}</div></div>))}</div>}
  </fieldset>
}
export type Info = { due: number; written: string[] } | null
export function PracticeForm({ subjects, subject: s0, topic: t0, filter: f0, info }: { subjects: Subject[]; subject?: string; topic?: string; filter?: string; info: Info }) {
  const router = useRouter()
  const filters: [string, string][] = info ? [...FILTERS.slice(0, 3), ['due', `Due for review (${info.due})`], FILTERS[3]] : [...FILTERS]
  const [subject, setSubject] = useState(subjects.find((s) => s.id === s0)?.id ?? '')
  const topics = subjects.find((s) => s.id === subject)?.topics ?? []
  const [picked, setPicked] = useState<string[]>(() => { const want = t0?.split(',') ?? []; return topics.filter((t) => want.includes(t.id)).map((t) => t.id) })
  const [filter, setFilter] = useState<string>(filters.some(([v]) => v === f0) ? f0! : 'all')
  const [kind, setKind] = useState<string>('')
  const mixed = subject ? info?.written.includes(subject) : info?.written.length // only then is there a choice
  const p_kind = mixed && kind ? { p_kind: kind } : null, kindArg = p_kind?.p_kind
  const [mode, setMode] = useState<Mode>('study')
  const [count, setCount] = useState(10)
  const [minutes, setMinutes] = useState('10')
  const [pool, setPool] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    let live = true
    setPool(null)
    browser().then((db) => db.rpc('count_pool', { p_subject: subject || null, p_topics: picked, p_filter: filter, ...(kindArg ? { p_kind: kindArg } : {}) })).then(({ data, error }) => { if (live) { setPool(error ? 0 : data); setErr(error ? 'Could not count the questions. Check your connection.' : '') } })
    return () => { live = false }
  }, [subject, picked, filter, kindArg])

  const mins = Math.round(Number(minutes)), badTime = mode === 'exam' && !(mins >= 1 && mins <= 360)
  const start = async () => {
    setBusy(true); setErr('')
    const { data, error } = await (await browser()).rpc('start_session', { p_subject: subject || null, p_topics: picked, p_mode: mode, p_count: count, p_filter: filter, p_minutes: mode === 'exam' ? mins : null, ...p_kind })
    if (error) { setErr(error.message); setBusy(false) } else router.push(`/session/${data}`)
  }
  return (
    <Box className="stack lg">
      <Chips name="subject" legend="Subject" value={subject} set={(v) => { setSubject(v); setPicked([]) }} items={[['', 'All mixed'], ...subjects.map((s) => [s.id, s.name] as const)]} />
      {topics.length > 0 && <Topics topics={topics} picked={picked} set={setPicked} />}
      <Chips name="filter" legend="Which questions" value={filter} set={setFilter} items={filters} />
      {filter === 'due' && <p className="hint" style={{ marginTop: -24 }}>Questions you got wrong come back after 1 day, then 3 days, then a week, until you get them right each time.</p>}
      {mixed ? <Chips name="kind" legend="Question types" value={kind} set={setKind} items={KINDS} /> : null}
      <div className="stack"><Chips<Mode> name="mode" legend="Mode" value={mode} set={(m) => { setMode(m); if (m === 'exam') setMinutes(String(count)) }} items={[['study', 'Study'], ['exam', 'Exam']]} />
        <p className="hint">{mode === 'study' ? 'The answer and explanation appear after each question.' : 'Against the clock. Answers appear only after you hand it in.'}</p></div>
      <Chips name="count" legend="How many" value={count} set={(c) => { setCount(c); setMinutes(String(c)) }} items={COUNTS.map((c) => [c, String(c)] as const)} />
      {mode === 'exam' && <label className="lbl" style={{ maxWidth: 220 }}>Minutes<input className="field" type="number" min={1} max={360} inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} />{badTime && <small>Between 1 and 360.</small>}</label>}
      <div className="row" aria-live="polite">
        <button type="button" className="big" disabled={busy || !pool || badTime} onClick={start}>{busy ? 'Getting ready' : pool ? `Start ${plural(Math.min(count, pool), 'question')}` : 'Start'}</button>
        <span className="soft">{pool === null ? 'Counting questions' : pool ? `${plural(pool, 'question')} to choose from` : 'No questions match that yet.'}</span>
      </div>
      {err && <p className="err" role="alert">{err}</p>}
    </Box>
  )
}
