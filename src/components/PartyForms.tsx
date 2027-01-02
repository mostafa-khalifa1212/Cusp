'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { type FormEvent, useState } from 'react'
import { browser } from '@/lib/supabase/client'
import { Box } from './ui'

export function PartyForms() {
  const router = useRouter()
  const [v, setV] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const send = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setErr(''); const { data, error } = await (await browser()).rpc('create_party', { p_name: v }); if (error) { setErr(error.message); setBusy(false) } else router.push(`/parties/${data}`) }
  return <Box><form className="stack" onSubmit={send}><h2>Start a party</h2><label className="lbl">Party name<small>You get a link to send to your friends. To join a friend’s party, open the link they send you.</small><input className="field" required maxLength={40} autoComplete="off" value={v} onChange={(e) => setV(e.target.value)} /></label>{err && <p className="err" role="alert">{err}</p>}<div><button className="btn hot" disabled={busy}>Create party</button></div></form></Box>
}
export function JoinParty({ code }: { code: string }) {
  const router = useRouter()
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const join = async () => {
    setBusy(true); setErr('')
    try {
      const r = await fetch('/api/join', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }) }), j = await r.json()
      if (r.ok) return router.replace(`/parties/${j.id}`)
      setErr(/no party has that code/i.test(j.error) ? 'This link no longer works. Ask your friend for a new one.' : j.error)
    } catch { setErr('That didn’t work. Check your connection and try again.') }
    setBusy(false)
  }
  return <>{err && <p className="err" role="alert">{err}</p>}<div className="row"><button type="button" className="btn hot" disabled={busy} onClick={join}>Join party</button><Link className="btn" href="/home">Not now</Link></div></>
}

export function PartyActions({ party, name, code }: { party: string; name: string; code: string }) {
  const router = useRouter()
  const [msg, setMsg] = useState('')
  const [sure, setSure] = useState(false)
  const link = () => `${location.origin}/join/${code}`
  const copy = () => navigator.clipboard.writeText(link()).then(() => setMsg('Link copied'), () => setMsg(`Copy it by hand: ${link()}`))
  // Phones open their share sheet. Where there is none, the link is copied.
  const invite = async () => {
    if (!navigator.share || !matchMedia('(pointer: coarse)').matches) return copy()
    try { await navigator.share({ title: 'Cusp', text: `Join my study party “${name}” on Cusp`, url: link() }) } catch (e) { if ((e as Error).name !== 'AbortError') await copy() }
  }
  return <div className="stack"><div className="row">
    <button type="button" className="btn hot" onClick={invite}>Invite friends</button>
    <button type="button" className="btn" onClick={copy}>Copy link</button>
    {sure ? <><button type="button" className="btn warn" onClick={async () => { const { error } = await (await browser()).rpc('leave_party', { p_party: party }); if (error) setMsg(error.message); else { router.push('/parties'); router.refresh() } }}>Yes, leave</button><button type="button" className="btn" onClick={() => setSure(false)}>Stay</button></> : <button type="button" className="btn" onClick={() => setSure(true)}>Leave party</button>}
  </div>{msg && <p role="status">{msg}</p>}</div>
}
export function RemoveMember({ party, user, name }: { party: string; user: string; name: string }) {
  const router = useRouter()
  const [sure, setSure] = useState(false)
  return <button type="button" className={`btn sm${sure ? ' warn' : ''}`} aria-label={`Remove ${name}`} onBlur={() => setSure(false)} onClick={async () => { if (!sure) return setSure(true); await (await browser()).rpc('remove_member', { p_party: party, p_user: user }); router.refresh() }}>{sure ? 'Sure?' : 'Remove'}</button>
}
