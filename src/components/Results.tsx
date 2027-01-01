import Link from 'next/link'
import { num, pct, plural, secs } from '@/lib/format'
import type { Question, Session } from '@/lib/types'
import { QuestionCard } from './QuestionCard'
import { ShareCard } from './ShareCard'
import { CheckIn } from './CheckIn'
import { Count } from './Count'
import { MarkLater } from './MarkLater'
import { FlagButton, ReportButton } from './QuestionTools'
import { Box, Fig } from './ui'

export function Results({ s }: { s: Session }) {
  const done = s.questions.filter((q) => q.answer), waits = (q: Question) => q.type !== 'mcq' && q.answer && q.reveal?.is_correct == null, waiting = s.questions.filter(waits)
  // an exam is marked out of every question; study only out of the ones you answered
  const marked = (s.mode === 'exam' ? s.questions : done).filter((q) => !waits(q)), score = (q: Question) => q.reveal?.score ?? (q.reveal?.is_correct ? 1 : 0), right = marked.reduce((t, q) => t + score(q), 0)
  const percent = marked.length ? Math.round((100 * right) / marked.length) : 0, line = `${num(right)} of ${marked.length} ${marked.some((q) => q.type !== 'mcq') ? 'marks' : 'correct'}`
  const time = done.reduce((t, q) => t + q.answer!.time_ms, 0)
  return (
    <div className="runner"><CheckIn />
      <div><h1>{s.mode === 'exam' ? 'Exam handed in' : 'Session finished'}</h1><p className="soft">{s.subject ?? 'All subjects mixed'}</p></div>
      <div className="figures" style={{ margin: '10px 0 16px' }}>
        {marked.length > 0 && <Fig n={<Count value={percent} suffix="%" />} label={line} />}
        <Fig n={`${done.length}/${s.questions.length}`} label="answered" /><Fig n={secs(done.length ? time / done.length : null)} label="average per question" />
      </div>
      {waiting.length > 0 && waiting[0].reveal?.marks !== undefined && <p className="mine"><b>{plural(waiting.length, 'written answer')} still {waiting.length === 1 ? 'needs' : 'need'} your mark.</b> Tick the points you wrote and {waiting.length === 1 ? 'it counts' : 'they count'} in your score. <a className="link" href={`#q-${waiting[0].id}`}>Start marking</a></p>}
      <div className="row"><Link className="big" href="/practice">Solve more</Link>{marked.length > 0 && !waiting.length && <ShareCard card={{ kind: 'score', title: s.mode === 'exam' ? 'My exam score' : 'My score', subject: s.subject ?? 'All subjects mixed', percent, line }}>Share my score</ShareCard>}<Link className="link" href="/progress">See my progress</Link></div>
      <h2 style={{ marginTop: 18 }}>Every question</h2>
      {s.questions.map((q, i) => (
        <div key={q.id} id={`q-${q.id}`}><Box className="q">
          <div className="row"><b>{i + 1}</b><span className={`tag${!q.answer || q.reveal?.is_correct === null ? ' off' : q.reveal?.is_correct ? '' : ' gold'}`}>{!q.answer ? 'Not answered' : q.reveal?.is_correct == null ? 'Not marked yet' : q.type !== 'mcq' ? `${pct(score(q), 1)}` : q.reveal.is_correct ? 'Correct' : 'Wrong'}</span><span className="soft small push">{q.answer ? secs(q.answer.time_ms) : ''}</span></div>
          {q.type !== 'mcq' && q.answer && q.reveal?.marks !== undefined ? <MarkLater session={s.id} q={q} /> : <QuestionCard q={q} />}
          <div className="row"><FlagButton id={q.id} on={q.flagged} /><ReportButton id={q.id} /></div>
        </Box></div>
      ))}
    </div>
  )
}
