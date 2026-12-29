'use client'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { clock } from '@/lib/format'
import { keyPoints } from '@/lib/points'
import { cue } from '@/lib/sound'
import { browser } from '@/lib/supabase/client'
import type { Question, Session } from '@/lib/types'
import { FlagButton, ReportButton } from './QuestionTools'
import { QuestionCard } from './QuestionCard'
import HoldButton from './reactbits/HoldButton'
import { Bar, Box } from './ui'

export function Runner({ s }: { s: Session }) {
  const router = useRouter()
  const exam = s.mode === 'exam'
  const [qs, setQs] = useState(s.questions)
  const [i, setI] = useState(() => Math.max(0, s.questions.findIndex((q) => !q.answer)))
  const [picks, setPicks] = useState<Record<string, string>>(() => Object.fromEntries(s.questions.flatMap((q) => (q.answer?.option_id ? [[q.id, q.answer.option_id]] : []))))
  const [texts, setTexts] = useState<Record<string, string>>(() => Object.fromEntries(s.questions.flatMap((q) => (q.answer?.text ? [[q.id, q.answer.text]] : []))))
  const [ticks, setTicks] = useState<Record<string, number[]>>({})
  const [cuts, setCuts] = useState<Record<string, string[]>>({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [fresh, setFresh] = useState('')
  const [now, setNow] = useState({ q: 0, left: s.seconds_left })
  const dialog = useRef<HTMLDialogElement>(null)
  const spent = useRef<Record<string, number>>(Object.fromEntries(s.questions.map((q) => [q.id, q.answer?.time_ms ?? 0])))
  const deadline = useRef<number | null>(null)
  const ended = useRef(false)
  const q = qs[i], answered = qs.filter((x) => x.answer).length, solved = Boolean(q.answer)

  // Saves go one after another, so an older answer can never land on top of a newer one.
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const save = useCallback((x: Question, option: string | null, text: string | null) => {
    const job = queue.current.then(async () => {
    const { data, error } = await (await browser()).rpc('submit_answer', { p_session: s.id, p_question: x.id, p_option: option, p_text: text, p_time_ms: Math.round(spent.current[x.id]) })
    if (error) { setErr(`Not saved: ${error.message}`); return false }
    setErr('')
    if (data.finished) { router.refresh(); return false }
    if (!exam && x.type === 'mcq' && data.reveal) { cue(data.reveal.is_correct ? 'right' : 'wrong'); setFresh(x.id) }
    setQs((all) => all.map((y) => (y.id === x.id ? { ...data, flagged: y.flagged } : y)))
    return true
    })
    queue.current = job.catch(() => {})
    return job
  }, [s.id, router, exam])

  const text = texts[q.id] ?? ''
  // What you type is kept on this device at once, so a refresh or a flat battery loses nothing.
  const draftKey = `cusp-draft-${s.id}`
  useEffect(() => {
    try {
      const kept = JSON.parse(localStorage.getItem(draftKey) ?? '{}') as Record<string, string>
      const open = Object.entries(kept).filter(([id]) => s.questions.some((x) => x.id === id && !x.reveal))
      if (open.length) setTexts((t) => ({ ...t, ...Object.fromEntries(open) }))
    } catch { /* private window */ }
  }, [draftKey, s.questions])
  const write = (t: string) => { const all = { ...texts, [q.id]: t }; setTexts(all); try { localStorage.setItem(draftKey, JSON.stringify(all)) } catch { /* private window */ } }

  // Written answers are marked by the student, point by point.
  const total = q.type !== 'mcq' && q.reveal && q.reveal.marks !== undefined && q.answer ? keyPoints(q.reveal.model_answer).total : 0
  const got = ticks[q.id] ?? q.reveal?.marks ?? [], unmarked = total > 0 && (q.reveal!.marks == null || (ticks[q.id] !== undefined && [...got].sort().join() !== [...q.reveal!.marks!].sort().join()))
  const mark = async () => {
    setBusy(true); setErr('')
    const { data, error } = await (await browser()).rpc('mark_answer', { p_session: s.id, p_question: q.id, p_marks: got, p_total: total })
    setBusy(false)
    if (error) { setErr(`Not saved: ${error.message}`); return false }
    cue(data.reveal.is_correct ? 'right' : 'wrong')
    setQs((all) => all.map((y) => (y.id === q.id ? { ...data, flagged: y.flagged } : y)))
    return true
  }
  /** Written exam answers are saved when you move on, and whenever you stop typing. */
  const flush = useCallback(async () => (exam && q.type !== 'mcq' && text.trim() && text !== q.answer?.text ? save(q, null, text) : true), [exam, q, text, save])
  useEffect(() => { if (!exam || q.type === 'mcq') return; const t = setTimeout(() => { if (!ended.current) void flush() }, 1500); return () => clearTimeout(t) }, [exam, q.type, flush])
  const finish = useCallback(async (force = false) => {
    if (ended.current) return
    ended.current = true; setBusy(true)
    await queue.current
    const ok = await flush()
    if (!ok && !force) { ended.current = false; setBusy(false); return }
    const { error } = await (await browser()).rpc('finish_session', { p_session: s.id })
    if (error) { setErr(error.message); ended.current = false; setBusy(false) } else { cue('finish'); try { localStorage.removeItem(draftKey) } catch { /* private window */ } router.refresh() }
  }, [flush, router, s.id, draftKey])
  const last = useRef(finish)
  useEffect(() => { last.current = finish })

  // Time counts only for the question on screen, while the tab is visible and the answer is open.
  useEffect(() => {
    let then = Date.now()
    if (s.seconds_left != null) deadline.current ??= Date.now() + s.seconds_left * 1000
    const tick = () => {
      const t = Date.now()
      if (!document.hidden && (exam || !solved)) spent.current[q.id] += Math.min(t - then, 2000)
      then = t
      const left = deadline.current == null ? null : Math.max(0, Math.ceil((deadline.current - t) / 1000))
      setNow({ q: spent.current[q.id], left })
      if (left === 0) void last.current(true)
    }
    tick()
    const timer = setInterval(tick, 500)
    return () => clearInterval(timer)
  }, [q.id, solved, exam, s.seconds_left])

  const go = async (n: number) => { if (busy || n < 0 || n >= qs.length) return; setBusy(true); const ok = await flush(); setBusy(false); if (ok) { setI(n); setFresh(''); setErr(''); window.scrollTo({ top: 0 }) } }
  const pick = (id: string) => { if (busy || q.reveal) return; setPicks({ ...picks, [q.id]: id }); if (exam) void save(q, id, null) }
  const check = async () => {
    if (busy || q.reveal) return
    if (q.type === 'mcq' ? !picks[q.id] : !text.trim()) return
    setBusy(true); await save(q, picks[q.id] ?? null, q.type === 'mcq' ? null : text); setBusy(false)
  }
  const isLast = i === qs.length - 1
  const forward = async () => { if (busy) return; if (!exam && !q.reveal) return void check(); if (unmarked && !await mark()) return; if (!isLast) return void go(i + 1); if (exam || answered < qs.length) dialog.current?.showModal(); else void finish() }

  const keys = useRef<(e: KeyboardEvent) => void>(() => {})
  useEffect(() => { keys.current = (e) => {
    const el = e.target as HTMLElement
    if (e.ctrlKey || e.metaKey || e.altKey || dialog.current?.open || el.closest('dialog') || el.matches('textarea, input:not([type=radio])')) return
    const n = 'abcdefgh'.indexOf(e.key.toLowerCase()), d = '12345678'.indexOf(e.key), o = q.options[n >= 0 ? n : d]
    if (e.key.length === 1 && o && q.type === 'mcq') { if (!q.reveal) cue('press'); pick(o.id) }
    else if (e.key === 'Enter' && !el.matches('button, a')) { e.preventDefault(); void forward() }
  } })
  useEffect(() => { const h = (e: KeyboardEvent) => keys.current(e); addEventListener('keydown', h); return () => removeEventListener('keydown', h) }, [])

  const canCheck = q.type === 'mcq' ? Boolean(picks[q.id]) : Boolean(text.trim())
  return (
    <div className="runner">
      <div className="runhead">
        <b>Question {i + 1} of {qs.length}</b><span className="soft">{q.subject}{q.topic ? `, ${q.topic}` : ''}</span>
        <span className={`time push${now.left != null && now.left <= 60 ? ' low' : ''}`} role="timer" aria-label={now.left != null ? 'Time left' : 'Time on this question'}>{clock(now.left ?? Math.floor(now.q / 1000))}</span>
      </div>
      <Bar value={(100 * answered) / qs.length} label={`${answered} of ${qs.length} answered`} />
      <Box className="q">
        <QuestionCard key={q.id} q={q} burst={fresh === q.id} pick={picks[q.id] ?? null} onPick={pick} text={text} onText={write} ticks={total ? got : undefined} onTick={total ? (t) => setTicks({ ...ticks, [q.id]: t }) : undefined}
          cut={cuts[q.id]} onCut={(id) => { const c = cuts[q.id] ?? []; setCuts({ ...cuts, [q.id]: c.includes(id) ? c.filter((x) => x !== id) : [...c, id] }) }} />
        {err && <p className="err" role="alert">{err}</p>}
        <div className="row">
          {i > 0 && <button type="button" className="btn" disabled={busy} onClick={() => go(i - 1)}>Back</button>}
          {!exam && !q.reveal && !isLast && <button type="button" className="btn" disabled={busy} onClick={() => go(i + 1)}>Skip</button>}
          <button type="button" className="btn hot push" disabled={busy || (!exam && !q.reveal && !canCheck)} onClick={forward}>{!exam && !q.reveal ? (q.type === 'mcq' ? 'Check answer' : 'Show model answer') : unmarked ? `${got.length ? `Save ${got.length} of ${total}` : 'None of these'}${isLast ? '' : ', go on'}` : isLast ? 'Finish' : 'Next question'}</button>
        </div>
      </Box>
      <div className="row"><FlagButton key={q.id} id={q.id} on={q.flagged} onChange={(f) => setQs((all) => all.map((y) => (y.id === q.id ? { ...y, flagged: f } : y)))} /><ReportButton key={`r${q.id}`} id={q.id} />
        <button type="button" className="link push" disabled={busy} onClick={() => dialog.current?.showModal()}>{exam ? 'Hand in' : 'End session'}</button></div>
      <div className="dots">{qs.map((x, n) => <button type="button" key={x.id} disabled={busy} aria-current={n === i ? 'step' : undefined} aria-label={`Question ${n + 1}${x.answer ? ', answered' : ''}${x.flagged ? ', flagged' : ''}`} className={x.reveal && x.reveal.is_correct !== null ? (x.reveal.is_correct ? 'good' : 'miss') : x.answer ? 'has' : ''} onClick={() => go(n)}>{n + 1}{x.flagged && '*'}</button>)}</div>
      <dialog ref={dialog} aria-labelledby="end-h"><Box className="stack">
        <h2 id="end-h">{exam ? 'Hand it in?' : 'End this session?'}</h2>
        <p>{answered < qs.length ? `${qs.length - answered} of ${qs.length} questions have no saved answer.` : 'Every question is answered.'}{exam ? ' You can’t change answers afterwards.' : ''}</p>
        <div className="row">{exam ? <HoldButton backgroundColor="var(--blue)" fillColor="var(--gold)" textColor="#fff" fillTextColor="var(--ink)" size="lg" radius={6} holdTime={900} resetAfter={600} doneLabel="Handed in" onHold={() => { dialog.current?.close(); void finish() }}>Hold to hand in</HoldButton> : <button type="button" className="btn hot" onClick={() => { dialog.current?.close(); void finish() }}>End session</button>}<button type="button" className="btn" onClick={() => dialog.current?.close()}>Keep solving</button></div>
      </Box></dialog>
    </div>
  )
}
