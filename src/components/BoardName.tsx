'use client'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { CHECK } from '@/lib/check'
import { nth } from '@/lib/format'
import { browser } from '@/lib/supabase/client'

/** Real name or nickname. `real` is null until they have chosen. */
function Pick({ id, name, nickname, real, onSaved }: { id: string; name: string; nickname: string; real: boolean | null; onSaved?: () => void }) {
  const router = useRouter()
  const [nick, setNick] = useState(nickname), [v, setV] = useState(real)
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<[boolean, string] | null>(null)
  const bad = () => setMsg([false, 'Not saved. Check your connection and try again.'])
  const choose = async (x: boolean) => {
    setBusy(true); setMsg(null)
    try {
      const { error } = await (await browser()).from('profiles').update({ show_name: x, board_asked: true }).eq('id', id)
      if (error) bad(); else { setV(x); setMsg([true, `Saved. You show up as ${x ? name : nick}.`]); router.refresh(); onSaved?.() }
    } catch { bad() }
    setBusy(false)
  }
  const another = async () => {
    setBusy(true); setMsg(null)
    try { const { data, error } = await (await browser()).rpc('new_nickname'); if (error) bad(); else { setNick(data as string); if (v === false) router.refresh() } } catch { bad() }
    setBusy(false)
  }
  return <div className="stack">
    <div className="names" role="group" aria-label="How you appear on the weekly board">
      <button type="button" aria-pressed={v === false} disabled={busy} onClick={() => choose(false)}><b>{nick}</b><small>A nickname. Your real name stays hidden, but friends in your parties may guess from your numbers.</small></button>
      <button type="button" aria-pressed={v === true} disabled={busy} onClick={() => choose(true)}><b>{name}</b><small>Your real name</small></button>
    </div>
    <div><button type="button" className="link" disabled={busy} onClick={another}>Give me another nickname</button></div>
    {msg && <p className={msg[0] ? 'okmsg' : 'err'} role="status">{msg[1]}</p>}
  </div>
}

/** On the Account page. */
export const BoardName = (p: { id: string; name: string; nickname: string; real: boolean | null }) => <div className="stack" id="board-name"><div><b>Your name on the weekly board</b><p className="small soft">The top 3 are on everyone’s Home page.</p></div><Pick {...p} /></div>

/** Asks once, when somebody who has not chosen is in the top three. Until they answer, the board shows their nickname. */
export function BoardAsk({ id }: { id: string }) {
  const path = usePathname(), box = useRef<HTMLDialogElement>(null), done = useRef(false)
  const [ask, setAsk] = useState<{ place: number; name: string; nickname: string } | null>(null)
  const look = useCallback(async () => {
    try {
      if (done.current || sessionStorage.getItem('cusp-board-later')) return
      const { data, error } = await (await browser()).rpc('board_ask')
      if (!error && data && !document.querySelector('dialog[open]')) setAsk(data)
    } catch { /* another page, another try */ }
  }, [])
  // never while someone is solving: on other pages, and when a session ends
  useEffect(() => { if (!path.startsWith('/session/')) void look() }, [path, look])
  useEffect(() => { const f = () => void look(); addEventListener(CHECK, f); return () => removeEventListener(CHECK, f) }, [look])
  useEffect(() => { if (ask && !box.current?.open) box.current?.showModal() }, [ask])
  if (!ask) return null
  const later = () => { try { sessionStorage.setItem('cusp-board-later', '1') } catch { /* asks again on the next page */ } setAsk(null) }
  return <dialog ref={box} className="boardask" aria-labelledby="ba-h" onCancel={(e) => { e.preventDefault(); later() }}><div className="box stack">
    <i className={`medal m${ask.place}`} aria-hidden="true">{ask.place}</i>
    <h2 id="ba-h">You’re {nth(ask.place)} this week!</h2>
    <p>The top 3 are on everyone’s Home page. Which name should they see?</p>
    <Pick id={id} name={ask.name} nickname={ask.nickname} real={null} onSaved={() => { done.current = true; setAsk(null) }} />
    <div className="row"><span className="small soft">You can change it later on the Account page.</span><button type="button" className="link push" onClick={later}>Not now</button></div>
  </div></dialog>
}
