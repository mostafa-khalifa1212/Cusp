'use client'
import { useRouter } from 'next/navigation'
import { type FormEvent, useState } from 'react'
import { browser } from '@/lib/supabase/client'
import { Box } from './ui'

function One({ title, label, button, fn, arg, max }: { title: string; label: string; button: string; fn: string; arg: string; max: number }) {
  const router = useRouter()
  const [v, setV] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const send = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setErr(''); const { data, error } = await (await browser()).rpc(fn, { [arg]: v }); if (error) { setErr(error.message); setBusy(false) } else router.push(`/parties/${data}`) }
  return <Box><form className="stack" onSubmit={send}><h2>{title}</h2><label className="lbl">{label}<input className="field" required maxLength={max} autoComplete="off" value={v} onChange={(e) => setV(e.target.value)} /></label>{err && <p className="err" role="alert">{err}</p>}<div><button className="btn hot" disabled={busy}>{button}</button></div></form></Box>
}
export const PartyForms = () => <div className="grid2"><One title="Join a party" label="Code from a friend" button="Join party" fn="join_party" arg="p_code" max={20} /><One title="Start a party" label="Party name" button="Create party" fn="create_party" arg="p_name" max={40} /></div>

export function PartyActions({ party, code }: { party: string; code: string }) {
  const router = useRouter()
  const [msg, setMsg] = useState('')
  const [sure, setSure] = useState(false)
  return <div className="stack"><div className="row">
    <button type="button" className="btn" onClick={() => navigator.clipboard.writeText(code).then(() => setMsg('Code copied'), () => setMsg(`Copy it by hand: ${code}`))}>Copy code</button>
    {sure ? <><button type="button" className="btn warn" onClick={async () => { const { error } = await (await browser()).rpc('leave_party', { p_party: party }); if (error) setMsg(error.message); else { router.push('/parties'); router.refresh() } }}>Yes, leave</button><button type="button" className="btn" onClick={() => setSure(false)}>Stay</button></> : <button type="button" className="btn" onClick={() => setSure(true)}>Leave party</button>}
  </div>{msg && <p role="status">{msg}</p>}</div>
}
export function RemoveMember({ party, user, name }: { party: string; user: string; name: string }) {
  const router = useRouter()
  const [sure, setSure] = useState(false)
  return <button type="button" className={`btn sm${sure ? ' warn' : ''}`} aria-label={`Remove ${name}`} onBlur={() => setSure(false)} onClick={async () => { if (!sure) return setSure(true); await (await browser()).rpc('remove_member', { p_party: party, p_user: user }); router.refresh() }}>{sure ? 'Sure?' : 'Remove'}</button>
}
