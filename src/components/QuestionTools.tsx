'use client'
import { useRef, useState } from 'react'
import { browser } from '@/lib/supabase/client'
import { Box } from './ui'

export function FlagButton({ id, on, onChange }: { id: string; on: boolean; onChange?: (on: boolean) => void }) {
  const [flag, setFlag] = useState(on)
  const [busy, setBusy] = useState(false)
  return <button type="button" className="btn sm" aria-pressed={flag} disabled={busy} onClick={async () => { setBusy(true); const { data, error } = await (await browser()).rpc('toggle_flag', { p_question: id }); setBusy(false); if (!error) { setFlag(data); onChange?.(data) } }}>{flag ? 'Flagged' : 'Flag for later'}</button>
}
export function ReportButton({ id }: { id: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [note, setNote] = useState('')
  const [msg, setMsg] = useState('')
  const [sent, setSent] = useState(false)
  return <>
    <button type="button" className="btn sm" onClick={() => dialog.current?.showModal()}>Report a mistake</button>
    <dialog ref={dialog} aria-label="Report a mistake"><Box>
      {sent ? <div className="stack"><h2>Thank you</h2><p>An admin will check this question.</p><div><button type="button" className="btn" onClick={() => dialog.current?.close()}>Close</button></div></div> : (
        <form className="stack" onSubmit={async (e) => { e.preventDefault(); setMsg(''); try { const r = await fetch('/api/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, note }) }); if (r.ok) setSent(true); else setMsg((await r.json()).error) } catch { setMsg('Not sent. Check your connection.') } }}>
          <h2>What’s wrong with it?</h2>
          <label className="lbl"><span className="sr">Your note</span><textarea className="field" rows={4} minLength={3} maxLength={1000} required value={note} onChange={(e) => setNote(e.target.value)} /></label>
          {msg && <p className="err" role="alert">{msg}</p>}
          <div className="row"><button className="btn hot">Send report</button><button type="button" className="btn" onClick={() => dialog.current?.close()}>Cancel</button></div>
        </form>)}
    </Box></dialog>
  </>
}
