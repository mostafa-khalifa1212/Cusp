'use client'
import Link from 'next/link'
import { num, pct } from '@/lib/format'
import { byLecture, readName } from '@/lib/lectures'
import type { Stats } from '@/lib/types'
import { useView } from '@/lib/useView'
import { QuickStart } from './QuickStart'
import { Box } from './ui'
import { ViewSwitch } from './ViewSwitch'

const ENOUGH = 5 // fewer answers than this say nothing yet
/** Lectures or topics from weakest to strongest. `below` leaves out the strong ones, `own` adds buttons to practise them. */
export function WeakList({ topics, title, limit, below = 2, own }: { topics: Stats['topics']; title: string; limit: number; below?: number; own?: boolean }) {
  const [view] = useView()
  const rows = (view === 'topic' ? topics.map((t) => { const r = readName(t.name); return { ...t, name: r.title ? `${r.title}: ${r.sub}` : t.name, note: r.key ? `${t.subject}, ${r.label.toLowerCase()}` : t.subject, ids: [t.id] } })
    : [...new Set(topics.map((t) => t.subject_id))].flatMap((id) => {
        const mine = topics.filter((t) => t.subject_id === id)
        return byLecture(mine).flatMap((l) => (l.key ? [{ id: `${id}/${l.key}`, name: `${l.label}: ${l.titles.join(', ')}`.replace(/: $/, ''), subject_id: id, note: mine[0].subject, ids: l.topics.map((t) => t.id), graded: l.topics.reduce((n, t) => n + t.graded, 0), correct: l.topics.reduce((n, t) => n + t.correct, 0) }]
          : l.topics.map((t) => ({ ...t, note: t.subject, ids: [t.id] }))))
      }))
    .filter((r) => r.graded >= ENOUGH && r.correct / r.graded < below).sort((a, b) => a.correct / a.graded - b.correct / b.graded || b.graded - a.graded).slice(0, limit)
  if (!topics.some((t) => t.graded >= ENOUGH) && !rows.length) return null
  if (!rows.length && below < 1) return null
  return (
    <section className="stack">
      <div className="row"><h2>{title}</h2><span className="push"><ViewSwitch /></span></div>
      <Box className="stack">
        <table><thead><tr><th>{view === 'topic' ? 'Topic' : 'Lecture'}</th><th className="n">Correct</th>{own ? <th><span className="sr">Practise</span></th> : <th className="n">Answered</th>}</tr></thead><tbody>
          {rows.map((r) => <tr key={r.id}><td><b>{r.name}</b><br /><span className="soft small">{r.note}{own ? `, ${num(r.correct)} of ${r.graded}` : ''}</span></td><td className="n">{pct(r.correct, r.graded)}</td><td className="n">{own ? <Link className="btn sm" href={`/practice?subject=${r.subject_id}&topic=${r.ids.join()}`}>Practise</Link> : r.graded}</td></tr>)}
        </tbody></table>
        {own && rows.length > 1 && <div><QuickStart topics={rows.slice(0, 5).flatMap((r) => r.ids)} className="btn hot">Practise your weakest {Math.min(5, rows.length)} together</QuickStart></div>}
      </Box>
    </section>
  )
}
