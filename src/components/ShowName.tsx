'use client'
import { useState } from 'react'
import { browser } from '@/lib/supabase/client'

/** Whether other students see this name on the weekly board. */
export function ShowName({ id, on }: { id: string; on: boolean }) {
  const [v, setV] = useState(on), [msg, setMsg] = useState<[boolean, string] | null>(null), [busy, setBusy] = useState(false)
  const save = async (x: boolean) => {
    setV(x); setBusy(true); setMsg(null)
    const { error } = await (await browser()).from('profiles').update({ show_name: x }).eq('id', id)
    setBusy(false); if (error) setV(!x)
    setMsg(error ? [false, 'Not saved. Check your connection and try again.'] : [true, x ? 'Saved. Your name is shown.' : 'Saved. You show up as “A student”.'])
  }
  return <div><label className="check"><input type="checkbox" checked={v} disabled={busy} onChange={(e) => save(e.target.checked)} /><span><b>Show my name on the weekly board</b><br /><span className="small soft">The top 3 are on everyone’s Home page. Without your name you still keep your place.</span></span></label>{msg && <p className={msg[0] ? 'okmsg' : 'err'} role="status">{msg[1]}</p>}</div>
}
