'use client'
import { useSyncExternalStore } from 'react'

export type View = 'lecture' | 'topic'
const KEY = 'cusp-view', heard = new Set<() => void>()
const read = (): View => { try { return localStorage.getItem(KEY) === 'topic' ? 'topic' : 'lecture' } catch { return 'lecture' } }
let memory: View | undefined
const listen = (f: () => void) => { heard.add(f); addEventListener('storage', f); return () => { heard.delete(f); removeEventListener('storage', f) } }
/** By lecture or by topic. One choice for the whole site, remembered on this device. */
export function useView() {
  const view = useSyncExternalStore(listen, () => memory ?? read(), () => 'lecture' as View)
  const set = (v: View) => { memory = v; try { localStorage.setItem(KEY, v) } catch { /* private window */ } heard.forEach((f) => f()) }
  return [view, set] as const
}
