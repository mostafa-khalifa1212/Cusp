'use client'
import { type FormEvent, useState } from 'react'
import { plural } from '@/lib/format'
import { YEARS } from '@/lib/year'

/** Goes into everyone's list of news, and to the phones of students who asked to hear about new lectures. */
export function Announce({ title: t0 = '', text: x0 = '', url = '/home', year: y0, onDone }: { title?: string; text?: string; url?: string; year?: number | null; onDone?: () => void }) {
  const [title, setTitle] = useState(t0), [text, setText] = useState(x0)
  const [year, setYear] = useState(y0 ? String(y0) : '')
  const [msg, setMsg] = useState<[boolean, string] | null>(null)
  const [busy, setBusy] = useState(false)
  const send = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null)
    try {
      const r = await fetch('/api/announce', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title, text, url, year: Number(year) || null }) }), j = await r.json()
      setMsg(r.ok ? [true, j.listed ? `It is in the news of everyone${year ? ` in year ${year}` : ''}${j.sent ? `, and ${plural(j.sent, 'device')} got a notification` : ''}.` : j.sent ? `Sent to ${plural(j.sent, 'device')}.` : `Nobody${year ? ` in year ${year}` : ''} has turned notifications on yet.`] : [false, j.error])
      if (r.ok && (j.sent || j.listed)) { setTitle(''); setText('') }
    } catch { setMsg([false, 'Not sent. Check your connection.']) }
    setBusy(false)
  }
  return <form className="stack" onSubmit={send}>
    <label className="lbl">Title<input className="field" required maxLength={80} placeholder="New in Microbiology: Lecture 12" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
    <label className="lbl">Text<input className="field" maxLength={200} placeholder="40 questions are ready" value={text} onChange={(e) => setText(e.target.value)} /></label>
    <label className="lbl">Who gets it<select className="field" value={year} onChange={(e) => setYear(e.target.value)}><option value="">Everyone</option>{YEARS.map((y) => <option key={y} value={y}>Year {y}</option>)}</select></label>
    {msg && <p className={msg[0] ? 'okmsg' : 'err'} role="status">{msg[1]}</p>}
    <div className="row"><button className="btn hot" disabled={busy || !title.trim()}>{year ? `Notify year ${year}` : 'Notify everyone'}</button>{onDone && <button type="button" className="btn" onClick={onDone}>{msg?.[0] ? 'Close' : 'Not now'}</button>}</div>
  </form>
}
