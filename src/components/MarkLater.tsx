'use client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { keyPoints } from '@/lib/points'
import { browser } from '@/lib/supabase/client'
import type { Question } from '@/lib/types'
import { QuestionCard } from './QuestionCard'

/** A written answer in the results, with its key points to tick. Marks can be changed later too. */
export function MarkLater({ session, q }: { session: string; q: Question }) {
  const router = useRouter()
  const { total } = keyPoints(q.reveal!.model_answer), saved = q.reveal!.marks
  const [ticks, setTicks] = useState(saved ?? [])
  const [state, setState] = useState<'' | 'busy' | string>('')
  const same = saved != null && [...ticks].sort().join() === [...saved].sort().join()
  const save = async () => {
    setState('busy')
    const { error } = await (await browser()).rpc('mark_answer', { p_session: session, p_question: q.id, p_marks: ticks, p_total: total })
    setState(error ? `Not saved: ${error.message}` : ''); if (!error) router.refresh()
  }
  return <><QuestionCard q={q} ticks={ticks} onTick={total ? setTicks : undefined} />
    {total > 0 && !same && <div className="row"><button type="button" className="btn hot" disabled={state === 'busy'} onClick={save}>{ticks.length ? `Save ${ticks.length} of ${total}` : 'None of these'}</button></div>}
    {state && state !== 'busy' && <p className="err" role="alert">{state}</p>}</>
}
