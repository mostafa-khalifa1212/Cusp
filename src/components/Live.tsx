'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { browser } from '@/lib/supabase/client'

/** Runs `fn` every `ms` while the tab is visible, and again as soon as it becomes visible. */
export function useWhileVisible(fn: () => void, ms: number) {
  const latest = useRef(fn)
  useEffect(() => { latest.current = fn })
  useEffect(() => {
    const go = () => { if (document.visibilityState === 'visible') latest.current() }
    const t = setInterval(go, ms)
    document.addEventListener('visibilitychange', go)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', go) }
  }, [ms])
}
/** Tells the database this person is here. A failure only means they look offline. */
export function Heartbeat() {
  const beat = () => { browser().then((db) => db.rpc('seen')).then(() => {}, () => {}) }
  useEffect(beat, [])
  useWhileVisible(beat, 60_000)
  return null
}
export function AutoRefresh() {
  const router = useRouter()
  useWhileVisible(() => router.refresh(), 30_000)
  return null
}
