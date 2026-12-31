'use client'
import { useRouter } from 'next/navigation'
import { type FormEvent, useState } from 'react'
import { browser } from '@/lib/supabase/client'

export type ClassChoice = { year: number; classOf: number; subjects: string[] }
/** Which class someone is in. On the welcome page it also asks for the name and then goes on to `next`. */
export function ClassPicker({ id, value, choices, name, next, check }: { check: boolean; id: string; value: number | null; choices: ClassChoice[]; name?: string; next?: string }) {
  const router = useRouter()
  const [pick, setPick] = useState(value), [who, setWho] = useState(name ?? '')
  const [msg, setMsg] = useState<[boolean, string] | null>(null), [busy, setBusy] = useState(false)
  const chosen = choices.find((c) => c.classOf === pick)
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!chosen) return setMsg([false, 'Choose your class first'])
    if (next && !who.trim()) return setMsg([false, 'Write your name first'])
    setBusy(true); setMsg(null)
    const { error } = await (await browser()).from('profiles').update({ class_of: chosen.classOf, ...(check && { class_checked: chosen.year }), ...(next && { full_name: who.trim() }) }).eq('id', id)
    if (error) { setMsg([false, 'Not saved. Check your connection and try again.']); setBusy(false); return }
    if (next) { router.replace(next); router.refresh() } else { setMsg([true, 'Saved']); setBusy(false); router.refresh() }
  }
  return <form className="stack" onSubmit={save}>
    {next && <label className="lbl">Your name<small>Friends in your study parties see it.</small><input className="field" required maxLength={80} autoComplete="name" value={who} onChange={(e) => setWho(e.target.value)} /></label>}
    <fieldset><legend>Your class</legend><div className="chips classes">{choices.map((c) => <label className="chip two" key={c.classOf}><input type="radio" name="class" checked={pick === c.classOf} onChange={() => { setPick(c.classOf); setMsg(null) }} /><b>Class of {c.classOf}</b><small>Year {c.year} now</small></label>)}</div></fieldset>
    <p className="small soft classnote" aria-live="polite"><b>Repeating a year?</b> Choose the class you study with now, not the one you started with.<br />{!chosen ? 'You see the subjects of that year.' : chosen.subjects.length ? `You will see ${chosen.subjects.join(', ')}.` : `There are no subjects for year ${chosen.year} yet. They will show up here when they are added.`}</p>
    <div className="row"><button className={next ? 'big' : 'btn hot'} disabled={busy}>{next ? 'Continue' : 'Save class'}</button>{msg && <span className={msg[0] ? 'okmsg' : 'err'} role={msg[0] ? 'status' : 'alert'}>{msg[1]}</span>}</div>
  </form>
}
