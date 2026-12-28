'use client'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { plural } from '@/lib/format'
import { CSV_HEAD, parse } from '@/lib/import'
import { browser } from '@/lib/supabase/client'
import { type Subject, TYPES } from '@/lib/types'
import { Box } from './ui'

const SAMPLE = `# Topic name
Q: Write the question here
A) A wrong option >> Why it is wrong (optional)
*B) The correct option, marked with a star
C) Another wrong option
Explanation: Shown to everyone afterwards (optional)

Q: Compare one thing and another
Type: compare
Model answer: Shown after the student submits`

export function Importer({ subjects }: { subjects: Subject[] }) {
  const router = useRouter()
  const [subject, setSubject] = useState('')
  const [src, setSrc] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<[boolean, string] | null>(null)
  const rows = useMemo(() => (src.trim() ? parse(src) : []), [src])
  const good = rows.filter((r) => !r.error), bad = rows.filter((r) => r.error)
  const send = async (status: 'draft' | 'published') => {
    setBusy(true); setMsg(null)
    const { data, error } = await (await browser()).rpc('import_questions', { p_subject: subject, p_status: status, p_rows: good.map((r) => r.q) })
    setBusy(false)
    if (error) return setMsg([false, `Nothing was imported. ${error.message}`])
    setSrc(''); setMsg([true, `${plural(data, 'question')} ${status === 'draft' ? 'saved as drafts' : 'published'}.${bad.length ? ` ${bad.length} with problems were left out.` : ''}`]); router.refresh()
  }
  return (
    <div className="editor">
      <Box className="stack lg">
        <label className="lbl">Subject<select className="field" value={subject} onChange={(e) => setSubject(e.target.value)}><option value="">Choose a subject</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="lbl">Questions<small>Paste text or cells from Excel, or open a .txt or .csv file.</small><textarea className="field mono" rows={16} spellCheck={false} value={src} onChange={(e) => { setSrc(e.target.value); setMsg(null) }} placeholder={SAMPLE} /></label>
        <div className="row"><label className="btn sm" style={{ position: 'relative', overflow: 'hidden' }}>Open a file<input type="file" accept=".txt,.csv,.tsv,.md,text/plain,text/csv" style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} onChange={async (e) => { const x = e.target.files?.[0]; e.target.value = ''; if (x) { setSrc(await x.text()); setMsg(null) } }} /></label></div>
        {rows.length > 0 && <p aria-live="polite"><b className="okmsg">{plural(good.length, 'question')} ready</b>{bad.length > 0 && <>, <b className="err">{bad.length} with problems</b></>}</p>}
        {msg && <p className={msg[0] ? 'okmsg' : 'err'} role="status">{msg[1]}</p>}
        {good.length > 1000 && <p className="err">Import 1000 at a time.</p>}
        <div className="row"><button type="button" className="btn hot" disabled={busy || !subject || !good.length || good.length > 1000} onClick={() => send('draft')}>Import as drafts</button><button type="button" className="btn" disabled={busy || !subject || !good.length || good.length > 1000} onClick={() => send('published')}>Import and publish</button>{!subject && good.length > 0 && <span className="soft">Choose a subject first.</span>}</div>
      </Box>
      <div className="stack">
        {rows.length ? <><h2>What was read</h2><Box className="qlist">{[...bad, ...good.slice(0, 50)].map((r) => <div key={r.line} style={{ padding: '12px 0', borderTop: '1.5px solid var(--line)' }}>{r.error && <p className="err">Line {r.line}: {r.error}</p>}<p className="qs">{r.q.stem || '(empty)'}</p><p className="soft small">{TYPES[r.q.type]}{r.q.topic ? `, ${r.q.topic}` : ''}{r.q.options.length ? `, ${r.q.options.length} options, correct: ${r.q.options.find((o) => o.is_correct)?.body ?? 'none'}` : ''}</p></div>)}{good.length > 50 && <p className="soft">And {good.length - 50} more.</p>}</Box></>
          : <><h2>How to write it</h2><Box className="stack"><pre className="mono scroll" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{SAMPLE}</pre><p className="soft small">Types: mcq, enumerate, compare, justify, classify. Pictures are added afterwards, in each question.</p><h3>Or a spreadsheet</h3><p className="small">Name the columns in the first row. Only “question” is required, and “correct” takes a letter.</p><p className="mono" style={{ overflowWrap: 'anywhere' }}>{CSV_HEAD.replaceAll(',', ', ')}</p></Box></>}
      </div>
    </div>
  )
}
