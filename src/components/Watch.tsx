'use client'
import { useEffect } from 'react'

const seen = new Set<string>()
// Lost connections, browser extensions and pages from before an update are not our bugs.
const NOISE = /ResizeObserver|Failed to fetch|Load failed|NetworkError|network error|AbortError|aborted|ChunkLoadError|Loading (CSS )?chunk|dynamically imported module|Script error|extension:\/\/|NEXT_/i
/** Tells the owner about an error, once per page visit. */
export function tellError(e: unknown) {
  const x = e instanceof Error ? e : new Error(typeof e === 'string' ? e : 'Unknown error')
  const message = `${x.name === 'Error' ? '' : `${x.name}: `}${x.message}`, detail = `${x.stack ?? ''}\n\n${navigator.userAgent}`
  if ((x as { digest?: string }).digest || NOISE.test(message) || NOISE.test(x.stack ?? '') || seen.has(message) || seen.size > 5) return
  seen.add(message)
  void fetch('/api/error', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message, detail, path: location.pathname }) }).catch(() => {})
}
export function Watch() {
  useEffect(() => {
    if ('serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js').catch(() => {})
    const a = (e: ErrorEvent) => tellError(e.error ?? e.message), b = (e: PromiseRejectionEvent) => tellError(e.reason)
    addEventListener('error', a); addEventListener('unhandledrejection', b)
    return () => { removeEventListener('error', a); removeEventListener('unhandledrejection', b) }
  }, [])
  return null
}
