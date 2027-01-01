'use client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { browser } from '@/lib/supabase/client'

export function NameForm({ id, name }: { id: string; name: string }) {
  const router = useRouter()
  const [v, setV] = useState(name)
  const [msg, setMsg] = useState<[boolean, string] | null>(null)
  return <form className="stack" onSubmit={async (e) => { e.preventDefault(); if (!v.trim()) return setMsg([false, 'Write a name first']); const { error } = await (await browser()).from('profiles').update({ full_name: v.trim() }).eq('id', id); setMsg(error ? [false, error.message] : [true, 'Saved']); if (!error) router.refresh() }}>
    <label className="lbl">Your name<small>People in your parties see this, and everyone if you are in the week’s top 3.</small><input className="field" required maxLength={80} value={v} onChange={(e) => { setV(e.target.value); setMsg(null) }} /></label>
    <div className="row"><button className="btn hot">Save name</button>{msg && <span className={msg[0] ? 'okmsg' : 'err'} role="status">{msg[1]}</span>}</div>
  </form>
}
