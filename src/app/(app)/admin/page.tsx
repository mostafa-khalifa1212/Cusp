import type { Metadata } from 'next'
import Link from 'next/link'
import { ResolveReport } from '@/components/AdminLists'
import { Box, Fig } from '@/components/ui'
import { pct, stamp } from '@/lib/format'
import { call, requireAdmin } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Admin' }
type Overview = {
  people: number; active_week: number; solved_week: number; published: number; drafts: number
  subjects: { id: string; name: string; published: number; drafts: number }[]
  hardest: { id: string; stem: string; subject: string; graded: number; correct: number }[]
  reports: { id: string; note: string; created_at: string; question_id: string; stem: string; by: string }[]
}
export default async function Admin() {
  await requireAdmin()
  const o = await call<Overview>('admin_overview')
  return (
    <div className="stack lg">
      <div className="row"><h1>Admin</h1><Link className="btn hot push" href="/admin/questions/new">New question</Link></div>
      <div className="figures"><Fig n={o.published} label="published questions" /><Fig n={o.drafts} label="drafts" /><Fig n={o.people} label="people" /><Fig n={o.active_week} label="active this week" /><Fig n={o.solved_week} label="answers this week" /></div>
      <Box className="stack"><h2>Reported by students</h2>{o.reports.length ? <div className="qlist">{o.reports.map((r) => <div key={r.id} className="row" style={{ borderTop: '1.5px solid var(--line)', padding: '14px 0' }}><div style={{ flex: '1 1 260px' }}><p className="pre"><b>{r.note}</b></p><p className="soft small">{r.by}, {stamp(r.created_at)}</p><p className="qs" style={{ marginTop: 6, fontWeight: 500 }}>{r.stem}</p></div><Link className="btn sm" href={`/admin/questions/${r.question_id}`}>Edit question</Link><ResolveReport id={r.id} /></div>)}</div> : <p className="soft">No open reports.</p>}</Box>
      <div className="grid2">
        <Box className="stack"><h2>Questions by subject</h2><table><thead><tr><th>Subject</th><th className="n">Published</th><th className="n">Drafts</th></tr></thead><tbody>{o.subjects.map((s) => <tr key={s.id}><td><Link href={`/admin/questions?subject=${s.id}`}><b>{s.name}</b></Link></td><td className="n">{s.published}</td><td className="n">{s.drafts}</td></tr>)}</tbody></table></Box>
        <Box className="stack"><h2>Most often wrong</h2>{o.hardest.length ? <div className="qlist">{o.hardest.map((q) => <Link key={q.id} href={`/admin/questions/${q.id}`}><span className="qs">{q.stem}</span><span className="soft small">{pct(q.correct, q.graded)} correct over {q.graded} answers, {q.subject}</span></Link>)}</div> : <p className="soft">Shows up once a question has five answers.</p>}</Box>
      </div>
    </div>
  )
}
