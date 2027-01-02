'use client'
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import { browser } from '@/lib/supabase/client'
import type { Message } from '@/lib/types'
import { useWhileVisible } from './Live'
import { Box } from './ui'

const when = (iso: string) => {
  const d = new Date(iso), today = new Date().toDateString() === d.toDateString()
  return d.toLocaleString('en-GB', today ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}
export function PartyChat({ party, mine, first }: { party: string; mine: boolean; first: Message[] }) {
  const [list, setList] = useState(first)
  const [more, setMore] = useState(first.length === 50)
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [ready, setReady] = useState(false) // times are written in the visitor's own zone
  const box = useRef<HTMLDivElement>(null), stick = useRef(true)

  const load = useCallback(async () => {
    try {
      const { data, error } = await (await browser()).rpc('party_chat', { p_party: party })
      if (error) return
      const now = data as Message[], from = now[0]?.id ?? Infinity
      // the newest 50 replace what we had, so a deleted message disappears here too
      setList((old) => { const next = now.length < 50 ? now : [...old.filter((m) => m.id < from), ...now]; return next.length === old.length && next.every((m, i) => m.id === old[i].id) ? old : next })
    } catch { /* the next round tries again */ }
  }, [party])
  useWhileVisible(load, 4000)
  useEffect(() => { setReady(true); void load() }, [load])
  useEffect(() => { const el = box.current; if (el && stick.current) el.scrollTop = el.scrollHeight }, [list])

  const older = async () => {
    const { data, error } = await (await browser()).rpc('party_chat', { p_party: party, p_before: list[0].id })
    if (error) return setErr(error.message)
    const el = box.current!, was = el.scrollHeight - el.scrollTop
    stick.current = false; setMore(data.length === 50); setList((l) => [...data, ...l])
    requestAnimationFrame(() => { el.scrollTop = el.scrollHeight - was })
  }
  const send = async (e?: FormEvent) => {
    e?.preventDefault()
    const t = text.trim()
    if (!t || busy) return
    setBusy(true); setErr('')
    try {
      const r = await fetch('/api/message', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ party, text: t }) })
      const j = await r.json()
      if (r.ok) { setText(''); stick.current = true; await load() } else setErr(j.error)
    } catch { setErr('Not sent. Check your connection.') }
    setBusy(false)
  }
  const drop = async (id: number) => { const { error } = await (await browser()).rpc('party_unsay', { p_message: id }); if (error) setErr(error.message); else setList((l) => l.filter((m) => m.id !== id)) }
  return (
    <Box className="stack">
      <h2>Messages</h2>
      <div className="chat" ref={box} tabIndex={0} role="log" aria-label="Messages" onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60 }}>
        {more && <button type="button" className="link" onClick={older}>Show older messages</button>}
        {list.length === 0 && <p className="soft">Nobody has written yet. Say hello, or ask who is solving tonight.</p>}
        {list.map((m, i) => m.kind === 'join' ? <p key={m.id} className="joined"><b>{m.me ? 'You' : m.name}</b> joined the party. {m.me ? 'Say hello!' : 'Welcome!'} <small>{ready ? when(m.at) : ''}</small></p> : <div key={m.id} className={`msg${m.me ? ' me' : ''}`}>
          {!m.me && (list[i - 1]?.name !== m.name || list[i - 1].kind === 'join') && <b>{m.name}</b>}
          <p className="pre">{m.body}</p>
          <small>{ready ? when(m.at) : ''}{(m.me || mine) && <Del onYes={() => drop(m.id)} />}</small>
        </div>)}
      </div>
      <form className="say" onSubmit={send}>
        <textarea className="field" rows={1} maxLength={1000} aria-label="Write a message" placeholder="Write a message" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(hover: hover)').matches) { e.preventDefault(); void send() } }} />
        <button className="btn hot" disabled={busy || !text.trim()}>Send</button>
      </form>
      {err && <p className="err" role="alert">{err}</p>}
    </Box>
  )
}
function Del({ onYes }: { onYes: () => void }) {
  const [sure, setSure] = useState(false)
  return <button type="button" onBlur={() => setSure(false)} onClick={() => (sure ? onYes() : setSure(true))}>{sure ? 'Sure?' : 'Delete'}</button>
}
