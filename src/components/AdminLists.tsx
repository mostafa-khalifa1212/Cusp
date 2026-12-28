'use client'
import { useRouter } from 'next/navigation'
import { type FormEvent, useState } from 'react'
import { browser } from '@/lib/supabase/client'
import type { Subject, Topic } from '@/lib/types'
import { Box } from './ui'

type Result = PromiseLike<{ error: { message: string; code?: string } | null }>
function useRun() {
  const router = useRouter()
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async (p: Result) => {
    setBusy(true); setErr('')
    const { error } = await p
    setBusy(false)
    if (error) setErr(error.code === '23505' ? 'That one already exists.' : error.code === '23503' ? 'It still has questions. Move or delete them first.' : error.message)
    else router.refresh()
    return !error
  }
  return { run, err, busy }
}
export function ResolveReport({ id }: { id: string }) {
  const { run, busy } = useRun()
  return <button type="button" className="btn sm" disabled={busy} onClick={() => run(browser().then((db) => db.from('reports').update({ resolved: true }).eq('id', id)))}>Mark as fixed</button>
}
export function AdminForm() {
  const { run, err, busy } = useRun()
  const [v, setV] = useState('')
  return <form className="stack" onSubmit={async (e) => { e.preventDefault(); if (await run(browser().then((db) => db.from('access_list').insert({ email: v.trim().toLowerCase(), role: 'admin' })))) setV('') }}>
    <label className="lbl">Make someone an admin<small>A Gmail address works too. They sign in with Google.</small><input className="field" type="email" required value={v} onChange={(e) => setV(e.target.value)} /></label>
    {err && <p className="err" role="alert">{err}</p>}<div><button className="btn hot" disabled={busy}>Add admin</button></div></form>
}
function Sure({ children, onYes, label }: { children: string; onYes: () => void; label: string }) {
  const [sure, setSure] = useState(false)
  return <button type="button" className={`btn sm${sure ? ' warn' : ''}`} aria-label={sure ? `Really ${label}?` : label} onBlur={() => setSure(false)} onClick={() => { if (sure) { setSure(false); onYes() } else setSure(true) }}>{sure ? 'Sure?' : children}</button>
}
export function RemoveAdmin({ email }: { email: string }) {
  const { run, err } = useRun()
  return <><Sure label={`remove ${email}`} onYes={() => run(browser().then((db) => db.from('access_list').delete().eq('email', email)))}>Remove</Sure>{err && <p className="err">{err}</p>}</>
}
function Item({ table, item, run }: { table: 'subjects' | 'topics'; item: Subject | Topic; run: (p: Result) => Promise<boolean> }) {
  const [name, setName] = useState(item.name)
  const save = () => { if (name.trim() && name.trim() !== item.name) void run(browser().then((db) => db.from(table).update({ name: name.trim() }).eq('id', item.id))); else setName(item.name) }
  return <input className="field" style={{ flex: '1 1 180px', width: 'auto' }} aria-label={`Rename ${item.name}`} maxLength={table === 'subjects' ? 80 : 120} value={name} onChange={(e) => setName(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
}
function Add({ label, onAdd }: { label: string; onAdd: (name: string) => Promise<boolean> }) {
  const [v, setV] = useState('')
  return <form className="row" onSubmit={async (e: FormEvent) => { e.preventDefault(); if (v.trim() && await onAdd(v.trim())) setV('') }}><input className="field" style={{ flex: '1 1 180px', width: 'auto' }} aria-label={label} placeholder={label} maxLength={80} value={v} onChange={(e) => setV(e.target.value)} /><button className="btn sm">Add</button></form>
}
export function SubjectList({ subjects }: { subjects: Subject[] }) {
  const { run, err } = useRun()
  return <div className="stack lg">
    <p>Click a name to change it. Changes save when you leave the box.</p>
    {err && <p className="err" role="alert">{err}</p>}
    <div className="grid2">{subjects.map((s) => <Box className="stack" key={s.id}>
      <div className="row"><Item key={s.name} table="subjects" item={s} run={run} /><button type="button" className="btn sm" onClick={() => run(browser().then((db) => db.from('subjects').update({ visible: !s.visible }).eq('id', s.id)))}>{s.visible ? 'Hide' : 'Show'}</button><Sure label={`delete ${s.name}`} onYes={() => run(browser().then((db) => db.from('subjects').delete().eq('id', s.id)))}>Delete</Sure></div>
      {!s.visible && <p><span className="tag gold">Hidden from students</span></p>}
      <h3>Topics</h3>
      {s.topics.map((t) => <div className="row" key={t.id}><Item key={t.name} table="topics" item={t} run={run} /><Sure label={`delete ${t.name}`} onYes={() => run(browser().then((db) => db.from('topics').delete().eq('id', t.id)))}>Delete</Sure></div>)}
      <Add label="New topic" onAdd={(name) => run(browser().then((db) => db.from('topics').insert({ subject_id: s.id, name, position: Math.max(0, ...s.topics.map((t) => t.position)) + 1 })))} />
    </Box>)}</div>
    <Box className="stack"><h2>New subject</h2><Add label="Subject name" onAdd={(name) => run(browser().then((db) => db.from('subjects').insert({ name, position: Math.max(0, ...subjects.map((s) => s.position)) + 1 })))} /></Box>
  </div>
}
