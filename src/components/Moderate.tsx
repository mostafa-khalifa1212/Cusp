'use client'
import { useRouter } from 'next/navigation'
import { type FormEvent, useRef, useState } from 'react'
import { stamp } from '@/lib/format'
import { browser } from '@/lib/supabase/client'
import { Box } from './ui'

const DAYS = [1, 3, 7, 14, 30]
/** Ban or delete one student. */
export function Moderate({ id, name, until, reason }: { id: string; name: string; until: string | null; reason: string }) {
  const router = useRouter()
  const ban = useRef<HTMLDialogElement>(null), del = useRef<HTMLDialogElement>(null)
  const [days, setDays] = useState('7'), [why, setWhy] = useState(''), [word, setWord] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const run = async (fn: string, args: object) => {
    setBusy(true); setErr('')
    const { error } = await (await browser()).rpc(fn, { p_user: id, ...args })
    setBusy(false)
    if (error) setErr(error.message)
    return !error
  }
  const open = (d: HTMLDialogElement | null) => { setErr(''); setWhy(''); setWord(''); d?.showModal() }
  const doBan = async (e: FormEvent) => { e.preventDefault(); if (await run('admin_ban', { p_days: Number(days), p_reason: why })) { ban.current?.close(); router.refresh() } }
  const doDelete = async (e: FormEvent) => { e.preventDefault(); if (await run('admin_delete', { p_reason: why })) { router.replace('/admin/people'); router.refresh() } }
  const problem = err && <p className="err" role="alert">{err}</p>
  return (
    <Box className="stack"><h2>Manage this account</h2>
      {until ? <p><span className="tag gold">Banned</span> until {stamp(until)}{reason && `. Reason: ${reason}`}</p> : <p className="soft">A ban locks them out for some days and keeps their progress. Deleting is for good.</p>}
      <div className="row">
        {until && <button type="button" className="btn" disabled={busy} onClick={async () => { if (await run('admin_ban', { p_days: 0 })) router.refresh() }}>End the ban</button>}
        <button type="button" className="btn" onClick={() => open(ban.current)}>{until ? 'Change the ban' : 'Ban'}</button>
        <button type="button" className="btn warn" onClick={() => open(del.current)}>Delete account</button>
      </div>
      {problem}
      <dialog ref={ban} aria-labelledby="ban-h"><Box><form className="stack" onSubmit={doBan}>
        <h2 id="ban-h">Ban {name}</h2>
        <p>They are locked out at once and can come back by themselves when the days are over.</p>
        <div className="chips" role="group" aria-label="Days">{DAYS.map((d) => <label className="chip" key={d}><input type="radio" name="days" checked={days === String(d)} onChange={() => setDays(String(d))} />{d} {d === 1 ? 'day' : 'days'}</label>)}</div>
        <label className="lbl">Number of days<input className="field" type="number" min={1} max={3650} step={1} required value={days} onChange={(e) => setDays(e.target.value)} /></label>
        <label className="lbl">Reason<small>Optional. They see it when they try to sign in.</small><input className="field" maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} /></label>
        {problem}<div className="row"><button className="btn warn" disabled={busy}>Ban them</button><button type="button" className="btn" onClick={() => ban.current?.close()}>Cancel</button></div>
      </form></Box></dialog>
      <dialog ref={del} aria-labelledby="adel-h"><Box><form className="stack" onSubmit={doDelete}>
        <h2 id="adel-h">Delete {name}?</h2>
        <p>Their answers, streak, flags and messages are deleted for good. The same Google or Microsoft account cannot join again unless an admin allows it on the People page.</p>
        <label className="lbl">Reason<small>Optional. Only admins see it.</small><input className="field" maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} /></label>
        <label className="lbl"><span>Write <b>delete</b> to go on</span><input className="field" autoComplete="off" autoCapitalize="none" value={word} onChange={(e) => setWord(e.target.value)} /></label>
        {problem}<div className="row"><button className="btn warn" disabled={busy || word.trim().toLowerCase() !== 'delete'}>Delete for good</button><button type="button" className="btn" onClick={() => del.current?.close()}>Cancel</button></div>
      </form></Box></dialog>
    </Box>
  )
}
