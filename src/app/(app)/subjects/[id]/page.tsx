import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { LectureList } from '@/components/LectureList'
import { Box } from '@/components/ui'
import { UUID, dayName } from '@/lib/format'
import { getEvents, getSubjects, requireProfile, tryCall } from '@/lib/supabase/server'
import type { TopicProgress } from '@/lib/types'

export const metadata: Metadata = { title: 'Course' }
const KIND = { lecture: 'Lecture', exam: 'Exam', other: 'Date' }
/** One course: what it is about, what is coming, and every lecture with how far you are. */
export default async function SubjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!UUID.test(id)) notFound()
  const [me, subjects, events, topics] = await Promise.all([requireProfile(), getSubjects(), getEvents(), tryCall<TopicProgress[]>('subject_topics', { p_subject: id })])
  const s = subjects.find((x) => x.id === id)
  if (!s?.visible) notFound()
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' })
  const mine = (events ?? []).filter((e) => e.subject_id === id), next = mine.filter((e) => e.day >= today), past = mine.filter((e) => e.day < today)
  const list = topics ?? s.topics.map((t) => ({ ...t, total: 0, done: 0, graded: 0, correct: 0, added: '' }))
  const row = (e: (typeof mine)[number]) => <div className="event" key={e.id}><b>{dayName(e.day, { weekday: 'short', day: 'numeric', month: 'short' })}</b><span>{e.title}</span><span className={`tag${e.kind === 'exam' ? ' gold' : ''}`}>{KIND[e.kind]}</span></div>
  return (
    <div className="stack lg">
      <div className="stack"><h1>{s.name}</h1>{s.overview && <p className="pre" style={{ maxWidth: '42em' }}>{s.overview}</p>}
        <div className="row"><Link className="big" href={`/practice?subject=${s.id}`}>Practise this course</Link>{me.role !== 'student' && <Link className="link" href="/admin/subjects">Edit the overview and dates</Link>}</div></div>
      {mine.length > 0 && <section className="stack"><h2>The plan</h2><Box className="qlist">{next.map(row)}{!next.length && <p className="soft">Nothing is planned from here on.</p>}{past.length > 0 && <details><summary>{past.length} before today</summary>{past.map(row)}</details>}</Box></section>}
      {list.length ? <LectureList subject={s.id} topics={list} /> : <Box><p>No questions here yet. They will show up lecture by lecture.</p></Box>}
    </div>
  )
}
