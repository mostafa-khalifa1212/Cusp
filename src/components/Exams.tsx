import Link from 'next/link'
import { Bar } from '@/components/ui'
import { SITE } from '@/lib/config'
import { dayName, plural, share } from '@/lib/format'
import type { Stats } from '@/lib/types'

/** Counts down to the exams in lib/config.ts. An exam leaves the list the day after it. */
export function Exams({ s }: { s: Stats }) {
  const next = SITE.exams.filter((e) => e.day >= s.today).sort((a, b) => a.day.localeCompare(b.day))
  if (!next.length) return null
  return (
    <section className="stack">
      <h2>{SITE.examsTitle}</h2>
      <ol className="exams">{next.map((e) => {
        const n = Math.round((Date.parse(e.day) - Date.parse(s.today)) / 864e5)
        const x = s.subjects.find((o) => o.name.toLowerCase() === e.subject.toLowerCase())
        return <li key={e.subject}>
          <p className="in">{n ? <><b>{n}</b> {n === 1 ? 'day' : 'days'}</> : <b>Today</b>}</p>
          <h3>{e.subject}</h3>
          <p className="soft">{dayName(e.day, { weekday: 'short', day: 'numeric', month: 'long' })}</p>
          {x && x.total > 0 ? <>
            <Bar value={share(x.done, x.total)} label={`${x.done} of ${x.total} questions done`} />
            <p className="small">{x.done < x.total ? `${plural(x.total - x.done, 'question')} left` : 'Every question done'}</p>
            <Link className="btn sm" href={`/practice?subject=${x.id}`}>Practise<span className="sr"> {e.subject}</span></Link>
          </> : <p className="small soft">No questions here yet</p>}
        </li>
      })}</ol>
    </section>
  )
}
