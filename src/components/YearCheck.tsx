'use client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { browser } from '@/lib/supabase/client'
import { studyYear } from '@/lib/year'
import { Box } from './ui'

/** After September moved a class on: did this person move with it, or repeat the year? Repeating means joining the class below. */
export function YearCheck({ id, classOf, was, year }: { id: string; classOf: number; was: number; year: number | null }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const save = async (set: { class_of?: number; class_checked: number | null }) => {
    setBusy(true); setErr('')
    const { error } = await (await browser()).from('profiles').update(set).eq('id', id)
    setBusy(false)
    if (error) setErr('Not saved. Check your connection and try again.'); else router.refresh()
  }
  // someone away for longer than a year still lands in the class that is in their old year now
  const repeat = classOf + ((year ?? 6) - was)
  const same = studyYear(repeat) === was
  return <Box className="stack yearcheck"><h2>{year ? `Welcome to year ${year}` : 'Your class has graduated'}</h2>
    <p>{year ? `A new study year has started, so Cusp now shows the subjects of year ${year}. Are you repeating year ${was} instead?` : `Congratulations! You can keep using every subject. Are you repeating year ${was} instead?`} Your answers and streak stay either way.</p>
    <div className="row"><button type="button" className="btn hot" disabled={busy} onClick={() => save({ class_checked: year })}>{year ? `I’m in year ${year}` : 'I graduated'}</button>{same && <button type="button" className="btn" disabled={busy} onClick={() => save({ class_of: repeat, class_checked: was })}>I’m repeating year {was}</button>}</div>
    {err && <p className="err" role="alert">{err}</p>}</Box>
}
