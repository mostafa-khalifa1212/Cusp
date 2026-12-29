'use client'
import { useRouter } from 'next/navigation'
import { type ReactNode, useState } from 'react'
import { browser } from '@/lib/supabase/client'

/** Starts a study session at once, without the practice page. */
export function QuickStart({ children, subject = null, topics = [], filter = 'all', count = 20, className = 'btn' }: { children: ReactNode; subject?: string | null; topics?: string[]; filter?: string; count?: number; className?: string }) {
  const router = useRouter()
  const [state, setState] = useState<'' | 'busy' | 'none'>('')
  const go = async () => {
    setState('busy')
    try {
      const { data, error } = await (await browser()).rpc('start_session', { p_subject: subject, p_topics: topics, p_mode: 'study', p_count: count, p_filter: filter, p_minutes: null })
      if (error) setState('none'); else router.push(`/session/${data}`)
    } catch { setState('none') }
  }
  return <button type="button" className={className} disabled={state === 'busy'} onClick={go}>{state === 'busy' ? 'Getting ready' : state === 'none' ? 'That didn’t start. Try again' : children}</button>
}
