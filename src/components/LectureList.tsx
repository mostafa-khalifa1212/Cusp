'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { pct, share } from '@/lib/format'
import { byLecture, byTitle, readName } from '@/lib/lectures'
import type { TopicProgress } from '@/lib/types'
import { useView } from '@/lib/useView'
import { Bar, Box } from './ui'
import { ViewSwitch } from './ViewSwitch'

const sum = (l: TopicProgress[], k: 'total' | 'done' | 'graded' | 'correct') => l.reduce((n, t) => n + t[k], 0)
export function LectureList({ subject, topics }: { subject: string; topics: TopicProgress[] }) {
  const [view] = useView()
  const [since, setSince] = useState(Infinity) // "new" depends on today, so only the browser decides it
  useEffect(() => setSince(Date.now() - 7 * 864e5), [])
  const row = (key: string, name: string, note: string, l: TopicProgress[]) => {
    const total = sum(l, 'total'), done = sum(l, 'done'), graded = sum(l, 'graded')
    return <div className="lec" key={key}>
      <div><h3>{name} {l.some((t) => t.added && Date.parse(t.added) > since) && <span className="tag gold">New</span>}</h3>{note && <p className="soft small">{note}</p>}</div>
      <Bar value={share(done, total)} label={`${done} of ${total} questions done`} />
      <span><b>{done}</b>/{total} done</span><span><b>{pct(sum(l, 'correct'), graded)}</b> right</span>
      <Link className="btn sm" href={`/practice?subject=${subject}&topic=${l.map((t) => t.id).join()}`}>Practise<span className="sr"> {name}</span></Link>
    </div>
  }
  const all = byLecture(topics)
  return <section className="stack"><div className="row"><h2>{view === 'lecture' ? 'Lectures' : 'Topics'}</h2><span className="push"><ViewSwitch /></span></div>
    <Box>{view === 'lecture' ? all.flatMap((l) => (l.key ? [row(l.key, l.label, l.titles.join(', '), l.topics)] : l.topics.map((t) => row(t.id, t.name, '', [t]))))
      : all.flatMap((l) => byTitle(l).flatMap((g) => g.topics.map((t) => row(t.id, readName(t.name).sub, [l.key && l.label, g.title].filter(Boolean).join(': '), [t]))))}</Box></section>
}
