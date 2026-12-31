'use client'
import { SubjectOptions } from '@/components/SubjectOptions'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { plural } from '@/lib/format'
import { CSV_HEAD, parse } from '@/lib/import'
import { browser } from '@/lib/supabase/client'
import { type Subject, TYPES } from '@/lib/types'
import { byLecture } from '@/lib/lectures'
import { Announce } from './Announce'
import { splitStem } from '@/lib/points'
import { Box } from './ui'

const SAMPLE = `# Topic name
Q: Write the question here
A) A wrong option >> Why it is wrong (optional)
*B) The correct option, marked with a star
C) Another wrong option
Explanation: Shown to everyone afterwards (optional)

Q: Compare one thing and another
Type: compare
Image: a-picture.png
Model answer: First key point, worth one tick
Second key point, on its own line`
const EXT: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' }
const STORED = /^[0-9a-f-]{36}\.(png|jpg|webp|gif)$/ // already on the site, as in a downloaded backup
const base = (n: string) => n.split(/[\\/]/).pop()!.toLowerCase()

export function Importer({ subjects }: { subjects: Subject[] }) {
  const router = useRouter()
  const [subject, setSubject] = useState('')
  const [src, setSrc] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<[boolean, string] | null>(null)
  const [pics, setPics] = useState<File[]>([])
  const [news, setNews] = useState<{ title: string; text: string; url: string; year?: number | null } | null>(null)
  const read = useMemo(() => (src.trim() ? parse(src) : []), [src])
  const rows = useMemo(() => read.map((r) => { const gone = r.q.images?.find((i) => !STORED.test(i) && !pics.some((p) => base(p.name) === base(i))); return gone && !r.error ? { ...r, error: `Add the picture ${gone} below` } : r }), [read, pics])
  const wantsPics = read.some((r) => r.q.images?.some((i) => !STORED.test(i)))
  const good = rows.filter((r) => !r.error), bad = rows.filter((r) => r.error)
  const send = async (status: 'draft' | 'published') => {
    setBusy(true); setMsg(null); setNews(null)
    const db = await browser(), put = new Map<string, string>()
    for (const name of new Set(good.flatMap((r) => r.q.images ?? []).filter((i) => !STORED.test(i)).map(base))) {
      const file = pics.find((p) => base(p.name) === name)!, ext = name.split('.').pop()!.replace('jpeg', 'jpg'), path = `${crypto.randomUUID()}.${ext}`
      const { error } = await db.storage.from('question-images').upload(path, file, { contentType: EXT[ext], cacheControl: '31536000' })
      if (error) { setBusy(false); return setMsg([false, `Nothing was imported. The picture ${file.name} was not accepted: ${error.message}`]) }
      put.set(name, path)
    }
    const { data, error } = await db.rpc('import_questions', { p_subject: subject, p_status: status, p_rows: good.map((r) => (r.q.images ? { ...r.q, images: r.q.images.map((i) => put.get(base(i)) ?? i) } : r.q)) })
    setBusy(false)
    if (error) return setMsg([false, `Nothing was imported. ${error.message}`])
    if (status === 'published') {
      const lectures = byLecture([...new Set(good.map((r) => r.q.topic ?? ''))].filter(Boolean).map((name) => ({ id: name, name }))).filter((l) => l.key)
      const s = subjects.find((x) => x.id === subject)!
      setNews({ title: `New in ${s.name}${lectures.length ? `: ${lectures.map((l) => l.label).join(', ')}` : ''}`.slice(0, 80), text: `${plural(data, 'question')} ready${lectures.length === 1 && lectures[0].titles.length ? ` on ${lectures[0].titles.join(', ')}` : ''}`.slice(0, 200), url: `/subjects/${s.id}`, year: s.year })
    }
    setSrc(''); setPics([]); setMsg([true, `${plural(data, 'question')} ${status === 'draft' ? 'saved as drafts' : 'published'}.${bad.length ? ` ${bad.length} with problems were left out.` : ''}`]); router.refresh()
  }
  return (
    <div className="editor">
      <Box className="stack lg">
        <label className="lbl">Subject<select className="field" value={subject} onChange={(e) => setSubject(e.target.value)}><option value="">Choose a subject</option><SubjectOptions subjects={subjects} /></select></label>
        <label className="lbl">Questions<small>Paste text or cells from Excel, or open a .txt or .csv file.</small><textarea className="field mono" rows={16} spellCheck={false} value={src} onChange={(e) => { setSrc(e.target.value); setMsg(null) }} placeholder={SAMPLE} /></label>
        <div className="row"><label className="btn sm" style={{ position: 'relative', overflow: 'hidden' }}>Open a file<input type="file" accept=".txt,.csv,.tsv,.md,text/plain,text/csv" style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} onChange={async (e) => { const x = e.target.files?.[0]; e.target.value = ''; if (x) { setSrc(await x.text()); setMsg(null) } }} /></label>{(wantsPics || pics.length > 0) && <label className="btn sm" style={{ position: 'relative', overflow: 'hidden' }}>{pics.length ? `${plural(pics.length, 'picture')} added` : 'Add the pictures'}<input type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif" style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} onChange={(e) => { setPics([...pics, ...(e.target.files ?? [])]); e.target.value = '' }} /></label>}</div>
        {rows.length > 0 && <p aria-live="polite"><b className="okmsg">{plural(good.length, 'question')} ready</b>{bad.length > 0 && <>, <b className="err">{bad.length} with problems</b></>}</p>}
        {msg && <p className={msg[0] ? 'okmsg' : 'err'} role="status">{msg[1]}</p>}
        {good.length > 1000 && <p className="err">Import 1000 at a time.</p>}
        <div className="row"><button type="button" className="btn hot" disabled={busy || !subject || !good.length || good.length > 1000} onClick={() => send('draft')}>Import as drafts</button><button type="button" className="btn" disabled={busy || !subject || !good.length || good.length > 1000} onClick={() => send('published')}>Import and publish</button>{!subject && good.length > 0 && <span className="soft">Choose a subject first.</span>}</div>
        {news && <div className="mine stack"><h3>Tell the students?</h3><Announce key={news.title} {...news} onDone={() => setNews(null)} /></div>}
      </Box>
      <div className="stack">
        {rows.length ? <><h2>What was read</h2><Box className="qlist">{[...bad, ...good.slice(0, 50)].map((r) => <div key={r.line} style={{ padding: '12px 0', borderTop: '1.5px solid var(--line)' }}>{r.error && <p className="err">Line {r.line}: {r.error}</p>}<p className="qs">{splitStem(r.q.stem).text || '(empty)'}</p><p className="soft small">{TYPES[r.q.type]}{r.q.topic ? `, ${r.q.topic}` : ''}{r.q.options.length ? `, ${r.q.options.length} options, correct: ${r.q.options.find((o) => o.is_correct)?.body ?? 'none'}` : ''}</p></div>)}{good.length > 50 && <p className="soft">And {good.length - 50} more.</p>}</Box></>
          : <><h2>How to write it</h2><Box className="stack"><pre className="mono scroll" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{SAMPLE}</pre><p className="soft small">Types: mcq, enumerate, compare, justify, classify. For a picture, write its file name and add the file when asked. In a written answer every line is one key point. For a map, start its title with &gt;, each branch with &gt;&gt; and the branches of a branch with &gt;&gt;&gt;. The question then shows the map with its names covered.</p><h3>Or a spreadsheet</h3><p className="small">Name the columns in the first row. Only “question” is required, and “correct” takes a letter.</p><p className="mono" style={{ overflowWrap: 'anywhere' }}>{CSV_HEAD.replaceAll(',', ', ')}</p></Box></>}
      </div>
    </div>
  )
}
