'use client'
import Link from 'next/link'
import { useState } from 'react'
import { ago, num, pct, plural, secs, share } from '@/lib/format'
import { browser } from '@/lib/supabase/client'
import type { QType } from '@/lib/types'
import { Box, Fig } from './ui'

export type Numbers = { solved: number; people: number; graded: number; correct: number; avg_ms: number | null; picks: { body: string; right: boolean; n: number }[] }
type Row = { id: string; person: string; name: string; score: number | null; ms: number; at: string; pick: number }
const L = 'ABCDEFGH'
/** How a question went, for admins. The names are fetched only when someone asks for them. */
export function QuestionNumbers({ id, type, n }: { id: string; type: QType; n: Numbers }) {
  const [rows, setRows] = useState<Row[] | null>(null), [err, setErr] = useState('')
  const load = async () => {
    setErr('')
    const { data, error } = await (await browser()).rpc('question_people', { p_question: id })
    if (error) setErr('The names didn’t load. Close this and try again.'); else setRows(data)
  }
  if (!n.solved) return <Box><p className="soft">Nobody has solved this question yet.</p></Box>
  const chose = n.picks.reduce((t, o) => t + o.n, 0)
  const result = (r: Row) => r.score == null ? <span className="soft">{type === 'mcq' ? 'Exam not handed in' : 'Not marked yet'}</span> : type === 'mcq' ? (Number(r.score) === 1 ? <b className="okmsg">Right</b> : <span><b className="err">Wrong</b>{r.pick > 0 && `, chose ${L[r.pick - 1]}`}</span>) : `${Math.round(Number(r.score) * 100)}% of the marks`
  return <Box className="stack">
    <div className="figures three">
      <Fig n={n.solved.toLocaleString('en')} label={n.solved === 1 ? 'time solved' : 'times solved'} note={`by ${plural(n.people, 'person', 'people')}`} />
      <Fig n={pct(n.correct, n.graded)} label={type === 'mcq' ? 'answered correctly' : 'of the marks, on average'} note={n.graded ? (type === 'mcq' ? `${num(n.correct)} of ${n.graded}` : `${plural(n.graded, 'answer')} marked`) : 'Nothing marked yet'} />
      <Fig n={secs(n.avg_ms)} label="average time" />
    </div>
    {type === 'mcq' && chose > 0 && <details className="fold"><summary>What they chose</summary><ul className="picks">{n.picks.map((o, i) => <li key={i}><b>{L[i]}</b><span>{o.body}{o.right && <em>Correct answer</em>}<span className="meter" aria-hidden="true"><i className={o.right ? 'ok' : ''} style={{ width: `${share(o.n, chose)}%` }} /></span></span><b>{pct(o.n, chose)}</b></li>)}</ul></details>}
    <details className="fold" onToggle={(e) => { if (e.currentTarget.open && !rows) void load() }}><summary>Who answered it</summary>
      {err ? <p className="err" role="alert">{err}</p> : !rows ? <p role="status">Getting the names</p> : <div className="scroll who"><table><thead><tr><th>Name</th><th>Result</th><th className="n">Time</th><th className="n">When</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id}><td><Link className="link" href={`/admin/people/${r.person}`}>{r.name}</Link></td><td>{result(r)}</td><td className="n">{secs(r.ms)}</td><td className="n">{ago(r.at)}</td></tr>)}</tbody></table>{n.solved > rows.length && <p className="small soft">The newest {rows.length} answers.</p>}</div>}
    </details>
  </Box>
}
