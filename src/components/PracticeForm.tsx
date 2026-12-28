'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { plural } from '@/lib/format'
import { browser } from '@/lib/supabase/client'
import type { Mode, Subject } from '@/lib/types'
import { Box } from './ui'

const FILTERS = [['all', 'Everything'], ['new', 'New to me'], ['wrong', 'Got wrong last time'], ['flagged', 'Flagged']] as const
const COUNTS = [10, 20, 40, 60, 100]

function Chips<T extends string | number>({ name, legend, value, set, items }: { name: string; legend: string; value: T; set: (v: T) => void; items: readonly (readonly [T, string])[] }) {
  return <fieldset><legend>{legend}</legend><div className="chips">{items.map(([v, t]) => <label className="chip" key={v}><input type="radio" name={name} checked={value === v} onChange={() => set(v)} />{t}</label>)}</div></fieldset>
}
export function PracticeForm({ subjects, subject: s0, topic: t0 }: { subjects: Subject[]; subject?: string; topic?: string }) {
  const router = useRouter()
  const [subject, setSubject] = useState(subjects.find((s) => s.id === s0)?.id ?? '')
  const topics = subjects.find((s) => s.id === subject)?.topics ?? []
  const [picked, setPicked] = useState<string[]>(topics.some((t) => t.id === t0) ? [t0!] : [])
  const [filter, setFilter] = useState<string>('all')
  const [mode, setMode] = useState<Mode>('study')
  const [count, setCount] = useState(10)
  const [minutes, setMinutes] = useState('10')
  const [pool, setPool] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    let live = true
    setPool(null)
    browser().then((db) => db.rpc('count_pool', { p_subject: subject || null, p_topics: picked, p_filter: filter })).then(({ data, error }) => { if (live) { setPool(error ? 0 : data); setErr(error ? 'Could not count the questions. Check your connection.' : '') } })
    return () => { live = false }
  }, [subject, picked, filter])

  const mins = Math.round(Number(minutes)), badTime = mode === 'exam' && !(mins >= 1 && mins <= 360)
  const start = async () => {
    setBusy(true); setErr('')
    const { data, error } = await (await browser()).rpc('start_session', { p_subject: subject || null, p_topics: picked, p_mode: mode, p_count: count, p_filter: filter, p_minutes: mode === 'exam' ? mins : null })
    if (error) { setErr(error.message); setBusy(false) } else router.push(`/session/${data}`)
  }
  return (
    <Box className="stack lg">
      <Chips name="subject" legend="Subject" value={subject} set={(v) => { setSubject(v); setPicked([]) }} items={[['', 'All mixed'], ...subjects.map((s) => [s.id, s.name] as const)]} />
      {topics.length > 0 && <fieldset><legend>Topics <span className="hint">(leave empty for all of them)</span></legend><div className="chips">{topics.map((t) => <label className="chip" key={t.id}><input type="checkbox" checked={picked.includes(t.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, t.id] : picked.filter((x) => x !== t.id))} />{t.name}</label>)}</div></fieldset>}
      <Chips name="filter" legend="Which questions" value={filter} set={setFilter} items={FILTERS} />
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
