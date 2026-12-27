import type { Metadata } from 'next'
import Link from 'next/link'
import { ResolveReport } from '@/components/AdminLists'
import { AutoRefresh } from '@/components/Live'
import { Cols } from '@/components/StatsView'
import { Box, Fig, Online } from '@/components/ui'
import { hours, pct, plural, secs, stamp } from '@/lib/format'
import { call, requireAdmin } from '@/lib/supabase/server'
import type { Activity } from '@/lib/types'

export const metadata: Metadata = { title: 'Admin' }
type Overview = {
  people: number; active_week: number; solved_week: number; published: number; drafts: number
  subjects: { id: string; name: string; published: number; drafts: number }[]
  hardest: { id: string; stem: string; subject: string; graded: number; correct: number }[]
  reports: { id: string; note: string; created_at: string; question_id: string; stem: string; by: string }[]
}
export default async function Admin() {
  await requireAdmin()
  const [o, a] = await Promise.all([call<Overview>('admin_overview'), call<Activity>('admin_activity')])
  return (
    <div className="stack lg">
      <AutoRefresh />
      <div className="row"><h1>Admin</h1><Link className="btn hot push" href="/admin/questions/new">New question</Link></div>
      <div className="figures"><Fig n={a.online_count} label="online now" /><Fig n={a.active_today} label="people solving today" note={`${o.active_week} this week`} /><Fig n={o.people} label="people" note={`${a.joined_week} joined this week`} /><Fig n={a.solved_today.toLocaleString('en')} label="answers today" note={`${o.solved_week.toLocaleString('en')} this week`} /><Fig n={o.published} label="published questions" note={plural(o.drafts, 'draft')} /></div>
      <div className="grid2">
        <Box className="stack"><h2>Online now</h2>{a.online.length ? <div className="qlist">{a.online.map((p) => <Link key={p.id} href={`/admin/people/${p.id}`}><span className="qs"><Online on /> {p.name}</span><span className="soft small">{p.solving ? `${p.solving.mode === 'exam' ? 'In an exam' : 'Solving'}, ${p.solving.subject ?? 'all subjects mixed'}` : 'On the site'}</span></Link>)}</div> : <p className="soft">Nobody right now.</p>}{a.online_count > a.online.length && <p className="soft small">and {a.online_count - a.online.length} more</p>}<div><Link className="btn sm" href="/admin/people">See everyone</Link></div></Box>
        <Box className="stack"><h2>Answers, last 14 days</h2><Cols short max={Math.max(1, ...a.days.map((d) => d.n))} data={a.days.map((d) => ({ day: d.day, v: d.n, t: String(d.n) }))} /></Box>
      </div>
      <Box className="stack"><h2>Everyone together</h2><div className="figures"><Fig n={a.solved.toLocaleString('en')} label="questions solved" /><Fig n={pct(a.correct, a.graded)} label="answered correctly" /><Fig n={secs(a.avg_ms)} label="average per question" /><Fig n={hours(a.total_ms)} label="time spent solving" /></div>
        <div className="scroll"><table><thead><tr><th>Subject</th><th className="n">Solved</th><th className="n">Correct</th><th className="n">Time each</th></tr></thead><tbody>{a.subjects.map((s) => <tr key={s.id}><td><b>{s.name}</b></td><td className="n">{s.solved.toLocaleString('en')}</td><td className="n">{pct(s.correct, s.graded)}</td><td className="n">{secs(s.avg_ms)}</td></tr>)}</tbody></table></div></Box>
      <Box className="stack"><h2>Reported by students</h2>{o.reports.length ? <div className="qlist">{o.reports.map((r) => <div key={r.id} className="row" style={{ borderTop: '1.5px solid var(--line)', padding: '14px 0' }}><div style={{ flex: '1 1 260px' }}><p className="pre"><b>{r.note}</b></p><p className="soft small">{r.by}, {stamp(r.created_at)}</p><p className="qs" style={{ marginTop: 6, fontWeight: 500 }}>{r.stem}</p></div><Link className="btn sm" href={`/admin/questions/${r.question_id}`}>Edit question</Link><ResolveReport id={r.id} /></div>)}</div> : <p className="soft">No open reports.</p>}</Box>
      <div className="grid2">
        <Box className="stack"><h2>Questions by subject</h2><table><thead><tr><th>Subject</th><th className="n">Published</th><th className="n">Drafts</th></tr></thead><tbody>{o.subjects.map((s) => <tr key={s.id}><td><Link href={`/admin/questions?subject=${s.id}`}><b>{s.name}</b></Link></td><td className="n">{s.published}</td><td className="n">{s.drafts}</td></tr>)}</tbody></table></Box>
        <Box className="stack"><h2>Most often wrong</h2>{o.hardest.length ? <div className="qlist">{o.hardest.map((q) => <Link key={q.id} href={`/admin/questions/${q.id}`}><span className="qs">{q.stem}</span><span className="soft small">{pct(q.correct, q.graded)} correct over {q.graded} answers, {q.subject}</span></Link>)}</div> : <p className="soft">Shows up once a question has five answers.</p>}</Box>
      </div>
    </div>
  )
}
