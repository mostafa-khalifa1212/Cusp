'use client'
import { useSyncExternalStore } from 'react'
import type { Cue } from '@/components/reactbits/sounds'

const KEY = 'cusp-sound', heard = new Set<() => void>()
const isOn = () => { try { return localStorage.getItem(KEY) === 'on' } catch { return false } }
const load = () => import('@/components/reactbits/sounds')
/** Plays a sound if this person turned sounds on. Nothing downloads before that. */
export const cue = (c: Cue) => { if (isOn()) load().then((m) => m.play(c), () => {}) }
export const warmUp = () => { load().then((m) => m.warm(), () => {}) }
export function useSound() {
  const on = useSyncExternalStore((f) => { heard.add(f); return () => heard.delete(f) }, isOn, () => false)
  return [on, () => { try { localStorage.setItem(KEY, on ? 'off' : 'on') } catch { /* private window: stays off */ } heard.forEach((f) => f()); cue('right') }] as const
}
