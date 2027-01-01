import { SubjectOptions } from '@/components/SubjectOptions'
import { splitStem } from '@/lib/points'
import type { Metadata } from 'next'
import Link from 'next/link'
import { ExportButton } from '@/components/ExportButton'
import { TopicOptions } from '@/components/TopicOptions'
import { Box } from '@/components/ui'
import { plural } from '@/lib/format'
import { getSubjects, requireAdmin, server } from '@/lib/supabase/server'
import { type QType, type Status, TYPES } from '@/lib/types'

export const metadata: Metadata = { title: 'Questions' }
/** Hardest needs a few answers first: one wrong answer does not make a question hard. */
const SORTS = { '': 'Newest first', solved: 'Most solved', hard: 'Hardest, 5+ answers' }, ENOUGH = 5
const SIZE = 30, uuid = /^[0-9a-f-]{36}$/i
type Q = Record<'subject' | 'topic' | 'type' | 'status' | 'q' | 'page' | 'import' | 'sort', string | undefined>
export default async function Questions({ searchParams }: { searchParams: Promise<Q> }) {
  await requireAdmin()
  const [f, subjects, db] = await Promise.all([searchParams, getSubjects(), server()])
  const page = Math.max(1, Math.floor(Number(f.page)) || 1)
  const ids = (f.topic ?? '').split(',').filter((x) => uuid.test(x)) // a whole lecture is several topics
  const batch = f.import && uuid.test(f.import) ? f.import : null // one import, whatever became of its questions
  const list = (numbers: boolean) => {
    let find = db.from('questions').select(`id,stem,type,status,images,subjects(name),topics(name)${numbers ? ',times_solved,percent_right' : ''}`, { count: 'exact' })
    if (numbers && f.sort === 'solved') find = find.order('times_solved', { ascending: false })
    if (numbers && f.sort === 'hard') find = find.gte('times_solved', ENOUGH).not('percent_right', 'is', null).order('percent_right').order('times_solved', { ascending: false })
    find = find.order('created_at', { ascending: false }).order('id').range((page - 1) * SIZE, page * SIZE - 1)
    if (f.subject && uuid.test(f.subject)) find = find.eq('subject_id', f.subject)
    if (ids.length) find = find.in('topic_id', ids)
    if (batch) find = find.eq('import_id', batch)
    if (f.type && f.type in TYPES) find = find.eq('type', f.type)
    if (f.status === 'draft' || f.status === 'published' || f.status === 'archived') find = find.eq('status', f.status)
    else if (!batch) find = find.neq('status', 'archived')
    if (f.q?.trim()) find = find.ilike('stem', `%${f.q.trim().replace(/[\\%_]/g, '\\$&')}%`)
    return find
  }
  let numbers = true, got = await list(true)
  if (got.error?.code === '42703') { numbers = false; got = await list(false) } // before migration 0010
  const { data, count, error } = got
  if (error && error.code !== 'PGRST103') throw new Error(error.message)
  const rows = (data ?? []) as unknown as { id: string; stem: string; type: QType; status: Status; images: string[]; subjects: { name: string }; topics: { name: string } | null; times_solved?: number; percent_right?: number | null }[]
  const to = (p: number) => `?${new URLSearchParams([...Object.entries(f).filter(([k, v]) => v && k !== 'page') as [string, string][], ['page', String(p)]])}`
  const chosen = subjects.find((s) => s.id === f.subject), topics = chosen?.topics ?? []
  return (
    <div className="stack lg">
      <div className="row"><h1>Questions</h1><Link className="btn hot push" href={`/admin/questions/new${f.subject ? `?subject=${encodeURIComponent(f.subject)}` : ''}`}>New question</Link></div>
      <form className="row" style={{ alignItems: 'end' }}>
        <label className="lbl" style={{ flex: '2 1 220px' }}>Search<input className="field" type="search" name="q" defaultValue={f.q} /></label>
        <label className="lbl" style={{ flex: '1 1 170px' }}>Subject<select className="field" name="subject" defaultValue={f.subject}><option value="">All</option><SubjectOptions subjects={subjects} /></select></label>
        {topics.length > 0 && <label className="lbl" style={{ flex: '1 1 170px' }}>Lecture or topic<select className="field" name="topic" defaultValue={f.topic}><option value="">All</option><TopicOptions topics={topics} whole /></select></label>}
        <label className="lbl" style={{ flex: '1 1 140px' }}>Type<select className="field" name="type" defaultValue={f.type}><option value="">All</option>{Object.entries(TYPES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label className="lbl" style={{ flex: '1 1 140px' }}>Status<select className="field" name="status" defaultValue={f.status}><option value="">In use</option><option value="published">Published</option><option value="draft">Drafts</option><option value="archived">Archived</option></select></label>
        {numbers && <label className="lbl" style={{ flex: '1 1 170px' }}>Sort by<select className="field" name="sort" defaultValue={f.sort}>{Object.entries(SORTS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>}
        <button className="btn">Filter</button>
      </form>
      {batch && <div className="row"><p><b>Showing one import.</b></p><Link className="btn sm" href="/admin/import#history">Import history</Link><Link className="btn sm" href="/admin/questions">Show all questions</Link></div>}
      <Box>{rows.length ? <div className={`qlist${numbers ? ' counted' : ''}`}>{rows.map((q) => <Link key={q.id} href={`/admin/questions/${q.id}`}><span><span className="qs">{splitStem(q.stem).text}</span><span className="row small soft" style={{ gap: 10 }}>{q.status !== 'published' && <span className="tag gold">{q.status === 'draft' ? 'Draft' : 'Archived'}</span>}<span>{TYPES[q.type]}</span><span>{q.subjects.name}{q.topics ? `, ${q.topics.name}` : ''}</span>{q.images.length > 0 && <span>{plural(q.images.length, 'picture')}</span>}</span></span>{numbers && <><span className="num"><b>{(q.times_solved ?? 0).toLocaleString('en')}</b> solved</span><span className="num"><b>{q.percent_right == null ? '–' : `${q.percent_right}%`}</b> {q.type === 'mcq' ? 'correct' : 'of marks'}</span></>}</Link>)}</div> : f.sort === 'hard' && numbers ? <p>No question here has {ENOUGH} marked answers yet.</p> : <p>No questions here yet. Write one, or <Link className="link" href="/admin/import">import a batch</Link>.</p>}</Box>
      <div className="row"><span className="soft">{plural(count ?? 0, 'question')}</span>{chosen && <ExportButton subject={chosen} />}{page > 1 && <Link className="btn sm push" href={to(page - 1)}>Previous</Link>}{(count ?? 0) > page * SIZE && <Link className={`btn sm${page > 1 ? '' : ' push'}`} href={to(page + 1)}>Next</Link>}</div>
    </div>
  )
}
