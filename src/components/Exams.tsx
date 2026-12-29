import Link from 'next/link'
import { Bar } from '@/components/ui'
import { SITE } from '@/lib/config'
import { dayName, plural, share } from '@/lib/format'
import type { Event, Stats } from '@/lib/types'

/** Counts down to the exams that admins entered under Subjects. An exam leaves the list the day after it. */
export function Exams({ s, events }: { s: Stats; events: Event[] | null }) {
  const all = events ? events.filter((e) => e.kind === 'exam').map((e) => ({ id: e.id, subject: s.subjects.find((x) => x.id === e.subject_id)?.name ?? e.title, title: e.title, day: e.day, hidden: Boolean(e.subject_id) && !s.subjects.some((x) => x.id === e.subject_id) }))
    : SITE.exams.map((e) => ({ id: e.subject, title: '', hidden: false, ...e }))
  const next = all.filter((e) => e.day >= s.today && !e.hidden).sort((a, b) => a.day.localeCompare(b.day)).slice(0, 8)
  if (!next.length) return null
  return (
    <section className="stack">
      <h2>Your exams</h2>
      <ol className="exams">{next.map((e) => {
        const n = Math.round((Date.parse(e.day) - Date.parse(s.today)) / 864e5)
        const x = s.subjects.find((o) => o.name.toLowerCase() === e.subject.toLowerCase())
        return <li key={e.id}>
          <p className="in">{n ? <><b>{n}</b> {n === 1 ? 'day' : 'days'}</> : <b>Today</b>}</p>
          <h3>{e.subject}</h3>
          <p className="soft">{dayName(e.day, { weekday: 'short', day: 'numeric', month: 'long' })}</p>
          {x && x.total > 0 ? <>
            <Bar value={share(x.done, x.total)} label={`${x.done} of ${x.total} questions done`} />
            <p className="small">{x.done < x.total ? `${plural(x.total - x.done, 'question')} left` : 'Every question done'}</p>
            <Link className="btn sm" href={`/practice?subject=${x.id}`}>Practise<span className="sr"> {e.subject}</span></Link>
          </> : <p className="small soft">{e.title !== e.subject ? 'No questions here yet' : ''}</p>}
        </li>
      })}</ol>
    </section>
  )
}
