import Link from 'next/link'
import { secs } from '@/lib/format'
import type { Session } from '@/lib/types'
import { QuestionCard } from './QuestionCard'
import { Count } from './Count'
import { FlagButton, ReportButton } from './QuestionTools'
import { Box, Fig } from './ui'

export function Results({ s }: { s: Session }) {
  const done = s.questions.filter((q) => q.answer), mcq = s.questions.filter((q) => q.type === 'mcq')
  // an exam is marked out of every question; study only out of the ones you answered
  const marked = s.mode === 'exam' ? mcq : mcq.filter((q) => q.answer), right = mcq.filter((q) => q.reveal?.is_correct).length
  const time = done.reduce((t, q) => t + q.answer!.time_ms, 0)
  return (
    <div className="runner">
      <div><h1>{s.mode === 'exam' ? 'Exam handed in' : 'Session finished'}</h1><p className="soft">{s.subject ?? 'All subjects mixed'}</p></div>
      <div className="figures" style={{ margin: '10px 0 16px' }}>
        {marked.length > 0 && <Fig n={<Count value={Math.round((100 * right) / marked.length)} suffix="%" />} label={`${right} of ${marked.length} correct`} />}
        <Fig n={`${done.length}/${s.questions.length}`} label="answered" /><Fig n={secs(done.length ? time / done.length : null)} label="average per question" />
      </div>
      <div className="row"><Link className="big" href="/practice">Solve more</Link><Link className="link" href="/progress">See my progress</Link></div>
      <h2 style={{ marginTop: 18 }}>Every question</h2>
      {s.questions.map((q, i) => (
        <Box key={q.id} className="q">
          <div className="row"><b>{i + 1}</b><span className={`tag${!q.answer || q.reveal?.is_correct === null ? ' off' : q.reveal?.is_correct ? '' : ' gold'}`}>{!q.answer ? 'Not answered' : q.reveal?.is_correct == null ? 'Compare with the model answer' : q.reveal.is_correct ? 'Correct' : 'Wrong'}</span><span className="soft small push">{q.answer ? secs(q.answer.time_ms) : ''}</span></div>
          <QuestionCard q={q} />
          <div className="row"><FlagButton id={q.id} on={q.flagged} /><ReportButton id={q.id} /></div>
        </Box>
      ))}
    </div>
  )
}
