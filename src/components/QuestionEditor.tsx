'use client'
import { SubjectOptions } from '@/components/SubjectOptions'
import { useRouter } from 'next/navigation'
import { type ClipboardEvent, useEffect, useRef, useState, type ReactNode } from 'react'
import { plural } from '@/lib/format'
import { problem } from '@/lib/import'
import { browser } from '@/lib/supabase/client'
import { imageUrl } from '@/lib/supabase/env'
import { type OptionDraft, type QType, type Question, type Status, type Subject, TYPES } from '@/lib/types'
import { type Around, Neighbours } from './Neighbours'
import { QuestionCard } from './QuestionCard'
import { keyPoints, splitStem, withMap } from '@/lib/points'
import { TopicOptions } from './TopicOptions'
import { Box } from './ui'

export type EditorQuestion = { id?: string; subject_id: string; topic_id: string | null; type: QType; status: Status; stem: string; images: string[]; model_answer: string; explanation: string; options: OptionDraft[] }
type Opt = OptionDraft & { key: number }
const L = 'ABCDEFGH', EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }

export function QuestionEditor({ subjects, q, start, around, children }: { children?: ReactNode; subjects: Subject[]; q?: EditorQuestion; around?: Around | null; start?: { subject?: string; topic?: string } }) {
  const router = useRouter()
  const next = useRef(0)
  const opt = (o?: Partial<OptionDraft>): Opt => ({ body: '', is_correct: false, wrong_note: '', ...o, key: next.current++ })
  const subject0 = subjects.find((s) => s.id === start?.subject) ?? subjects[0]
  const [f, setF] = useState<Omit<EditorQuestion, 'options'>>(() => q ? { id: q.id, subject_id: q.subject_id, topic_id: q.topic_id, type: q.type, status: q.status, stem: splitStem(q.stem).text, images: q.images, model_answer: q.model_answer, explanation: q.explanation }
    : { subject_id: subject0?.id ?? '', topic_id: subject0?.topics.find((t) => t.id === start?.topic)?.id ?? null, type: 'mcq', status: 'draft', stem: '', images: [], model_answer: '', explanation: '' })
  const [opts, setOpts] = useState<Opt[]>(() => (q?.options.length ? q.options.map(opt) : Array.from({ length: 5 }, () => opt())))
  const [topic, setTopic] = useState<string | null>(null) // a new topic being typed
  const [msg, setMsg] = useState<[boolean, string] | null>(null)
  const [busy, setBusy] = useState(false)
  const [uploads, setUploads] = useState(0)
  const [sure, setSure] = useState(false)
  const dirty = useRef(false)
  const set = (p: Partial<typeof f>) => { dirty.current = true; setMsg(null); setF((x) => ({ ...x, ...p })) }
  const setOpt = (key: number, p: Partial<Opt>) => { dirty.current = true; setMsg(null); setOpts((all) => all.map((o) => (o.key === key ? { ...o, ...p } : p.is_correct ? { ...o, is_correct: false } : o))) }
  useEffect(() => { const h = (e: BeforeUnloadEvent) => { if (dirty.current) e.preventDefault() }; addEventListener('beforeunload', h); return () => removeEventListener('beforeunload', h) }, [])

  const topics = subjects.find((s) => s.id === f.subject_id)?.topics ?? []
  const filled = opts.filter((o) => o.body.trim() || o.is_correct || o.wrong_note.trim())

  const upload = async (files: File[]) => {
    const good = files.filter((x) => EXT[x.type] && x.size <= 5 * 1024 * 1024).slice(0, 6 - f.images.length - uploads)
    if (good.length < files.length) setMsg([false, 'Some pictures were left out. Use up to 6 PNG, JPG, WebP or GIF files under 5 MB each.'])
    setUploads((n) => n + good.length)
    for (const file of good) {
      const path = `${crypto.randomUUID()}.${EXT[file.type]}`
      const { error } = await (await browser()).storage.from('question-images').upload(path, file, { contentType: file.type, cacheControl: '31536000' })
      setUploads((n) => n - 1)
      if (error) setMsg([false, `Picture not uploaded: ${error.message}`])
      else { dirty.current = true; setF((x) => ({ ...x, images: [...x.images, path] })) }
    }
  }
  const paste = (e: ClipboardEvent) => {
    const files = [...e.clipboardData.files].filter((x) => x.type.startsWith('image/'))
    if (files.length && !e.clipboardData.getData('text/plain')) { e.preventDefault(); void upload(files) }
  }
  const save = async (status: Status, another = false) => {
    if (busy || uploads) return
    const wrong = status === 'published' ? problem({ ...f, options: filled }) : !f.stem.trim() ? 'Write the question first' : f.type === 'mcq' && filled.some((o) => !o.body.trim()) ? 'One option is empty' : null
    if (wrong) return setMsg([false, `${wrong}.`])
    setBusy(true); setMsg(null)
    const db = await browser()
    let topic_id = f.topic_id
    if (topic?.trim()) {
      const old = topics.find((t) => t.name.toLowerCase() === topic.trim().toLowerCase())
      if (old) topic_id = old.id
      else {
        const { data, error } = await db.from('topics').insert({ subject_id: f.subject_id, name: topic.trim(), position: Math.max(0, ...topics.map((t) => t.position)) + 1 }).select('id').single()
        if (error) { setBusy(false); return setMsg([false, error.message]) }
        topic_id = data.id
      }
    }
    const { data: id, error } = await db.rpc('save_question', { p: { ...f, stem: withMap(f.type, f.stem, f.model_answer), topic_id, status, options: filled.map(({ key: _, ...o }) => o) } })
    setBusy(false)
    if (error) return setMsg([false, error.message])
    dirty.current = false; setTopic(null)
    if (another) {
      setF({ ...f, id: undefined, topic_id, status: 'draft', stem: '', images: [], model_answer: '', explanation: '' }); setOpts(Array.from({ length: Math.max(2, filled.length || 5) }, () => opt()))
      setMsg([true, status === 'published' ? 'Published. Here is a fresh one.' : 'Draft saved. Here is a fresh one.']); window.scrollTo({ top: 0 }); router.refresh()
      if (f.id) router.replace(`/admin/questions/new?subject=${f.subject_id}${topic_id ? `&topic=${topic_id}` : ''}`)
      return
    }
    if (!f.id) return router.replace(`/admin/questions/${id}`)
    const { data } = await db.from('options').select('id,body,is_correct,wrong_note').eq('question_id', id).order('position') // new options now have ids
    if (data?.length) setOpts(data.map(opt))
    setF((x) => ({ ...x, topic_id, status })); setMsg([true, status === 'published' ? 'Saved and live.' : 'Saved.']); router.refresh()
  }
  const remove = async () => {
    if (!sure) return setSure(true)
    const { data, error } = await (await browser()).rpc('delete_question', { p_question: f.id })
    if (error) return setMsg([false, error.message])
    dirty.current = false
    if (data === 'archived') { set({ status: 'archived' }); dirty.current = false; setSure(false); setMsg([true, 'Archived, because students already solved it. Their statistics stay the same.']) } else { router.replace('/admin/questions'); router.refresh() }
  }
  const right = filled.find((o) => o.is_correct), wrongOne = filled.find((o) => !o.is_correct && o.wrong_note.trim())
  const [shown, setShown] = useState(false)
  const preview: Question = {
    id: 'preview', type: f.type, stem: withMap(f.type, f.stem || 'Your question appears here', f.model_answer), images: f.images, subject: '', topic: null, flagged: false, options: filled.map((o) => ({ id: String(o.key), body: o.body || '…' })),
    answer: null, reveal: shown ? { is_correct: !wrongOne, correct_option_id: right ? String(right.key) : null, wrong_note: wrongOne?.wrong_note ?? null, explanation: f.explanation, model_answer: f.model_answer } : null,
  }
  return (
    <div className="stack lg" onPaste={paste}>
      <div className="row"><h1>{f.id ? 'Edit question' : 'New question'}</h1>{f.id && <span className={`tag${f.status === 'published' ? '' : ' gold'}`}>{f.status[0].toUpperCase() + f.status.slice(1)}</span>}{around && <Neighbours around={around} unsaved={() => dirty.current} />}</div>
      {children}
      <div className="editor">
        <Box className="stack lg">
          <div className="grid2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))' }}>
            <label className="lbl">Subject<select className="field" value={f.subject_id} onChange={(e) => { set({ subject_id: e.target.value, topic_id: null }); setTopic(null) }}><SubjectOptions subjects={subjects} /></select></label>
            <div className="stack" style={{ gap: 8 }}><label className="lbl">Topic<select className="field" value={topic !== null ? '+' : f.topic_id ?? ''} onChange={(e) => { if (e.target.value === '+') setTopic(''); else { setTopic(null); set({ topic_id: e.target.value || null }) } }}><option value="">None</option><TopicOptions topics={topics} /><option value="+">New topic…</option></select></label>
              {topic !== null && <input className="field" aria-label="New topic name" autoFocus maxLength={120} value={topic} onChange={(e) => { dirty.current = true; setTopic(e.target.value) }} />}</div>
          </div>
          <fieldset><legend>Type</legend><div className="chips">{(Object.entries(TYPES) as [QType, string][]).map(([k, t]) => <label className="chip" key={k}><input type="radio" name="type" checked={f.type === k} onChange={() => set({ type: k })} />{t}</label>)}</div></fieldset>
          <label className="lbl">Question<textarea id="stem" className="field" rows={4} maxLength={6000} value={f.stem} onChange={(e) => set({ stem: e.target.value })} /></label>
          <div className="stack" style={{ gap: 10 }}>
            <div className="dropzone row" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void upload([...e.dataTransfer.files]) }}>
              <span>{uploads ? 'Uploading…' : 'Paste a picture anywhere on this page, or drop it here.'}</span>
              <label className="btn sm push" style={{ position: 'relative', overflow: 'hidden' }}>Choose files<input type="file" accept={Object.keys(EXT).join()} multiple style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} onChange={(e) => { void upload([...(e.target.files ?? [])]); e.target.value = '' }} /></label>
            </div>
            {f.images.length > 0 && <div className="thumbs">{f.images.map((src, i) => <div key={src}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={imageUrl(src)} alt={`Picture ${i + 1}`} /><button type="button" className="x" aria-label={`Remove picture ${i + 1}`} onClick={() => set({ images: f.images.filter((x) => x !== src) })}>×</button></div>)}</div>}
          </div>
          {f.type === 'mcq' ? (
            <fieldset className="stack"><legend>Options <span className="hint">Mark the correct one. The line under a wrong option is optional, and shows only to people who picked it.</span></legend>
              {opts.map((o, i) => <div className="optedit" key={o.key}>
                <input type="radio" name="correct" checked={o.is_correct} aria-label={`${L[i]} is correct`} onChange={() => setOpt(o.key, { is_correct: true })} />
                <input className="field" aria-label={`Option ${L[i]}`} placeholder={`Option ${L[i]}`} maxLength={1000} value={o.body} onChange={(e) => setOpt(o.key, { body: e.target.value })} />
                <button type="button" className="x" aria-label={`Remove option ${L[i]}`} disabled={opts.length <= 2} onClick={() => { dirty.current = true; setOpts(opts.filter((x) => x.key !== o.key)) }}>×</button>
                {!o.is_correct && <input className="field note" aria-label={`Why ${L[i]} is wrong`} placeholder="Why it’s wrong (optional)" maxLength={500} value={o.wrong_note} onChange={(e) => setOpt(o.key, { wrong_note: e.target.value })} />}
              </div>)}
              {opts.length < 8 && <div><button type="button" className="btn sm" onClick={() => setOpts([...opts, opt()])}>Add option</button></div>}
            </fieldset>
          ) : <label className="lbl">Model answer<small>Put each key point on its own line. Students tick the ones they wrote, and each is worth the same. End a line with : to make it a heading, or put | between cells for a table whose first row is the heading. For a map, start its title with &gt;, each branch with &gt;&gt; and the branches of a branch with &gt;&gt;&gt;: the question shows it with the names covered.</small><textarea className="field" rows={8} value={f.model_answer} onChange={(e) => set({ model_answer: e.target.value })} />{f.model_answer.trim() && <small>{plural(keyPoints(f.model_answer).total, 'key point')}</small>}</label>}
          <label className="lbl">Explanation<small>Optional. Shown to everyone after answering.</small><textarea className="field" rows={4} value={f.explanation} onChange={(e) => set({ explanation: e.target.value })} /></label>
          {msg && <p className={msg[0] ? 'okmsg' : 'err'} role="status">{msg[1]}</p>}
          <div className="row"><button type="button" className="btn hot" disabled={busy || uploads > 0} onClick={() => save('published')}>{f.status === 'published' ? 'Save' : 'Publish'}</button><button type="button" className="btn" disabled={busy || uploads > 0} onClick={() => save('published', true)}>{f.status === 'published' ? 'Save and write another' : 'Publish and write another'}</button><button type="button" className="btn" disabled={busy || uploads > 0} onClick={() => save('draft')}>{f.status === 'published' ? 'Take offline' : 'Save draft'}</button>
            {f.id && f.status !== 'archived' && <button type="button" className="btn warn push" onBlur={() => setSure(false)} onClick={remove}>{sure ? 'Really delete?' : 'Delete'}</button>}</div>
        </Box>
        <div className="stack"><div className="row"><h2>Preview</h2><button type="button" className="btn sm push" aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? 'Hide answer' : 'Show answer'}</button></div><Box><QuestionCard q={preview} pick={shown ? String((wrongOne ?? right)?.key) : null} /></Box></div>
      </div>
    </div>
  )
}
