'use client'
import { type ComponentType, useEffect, useState } from 'react'
import type { TopographyProps } from './reactbits/Topography'

const SPEED = 0.22
/**
 * The moving contour map. The printed lines are there from the start; this replaces them once the page is idle.
 * It draws only while it is on screen in an open tab. `calm` is for pages people come back to all day: fewer pixels,
 * and after 15 s it drifts to a stop and then draws only when the pointer moves over it.
 */
export function LiveMap({ calm }: { calm?: boolean }) {
  const [speed, setSpeed] = useState(SPEED)
  const [Map, setMap] = useState<ComponentType<TopographyProps> | null>(null)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return
    if (calm && ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) < 4) return
    if (!document.createElement('canvas').getContext('webgl2')) return
    let live = true
    const go = () => import('./reactbits/Topography').then((m) => { if (live) setMap(() => m.default) }, () => {})
    const t = setTimeout(go, 600)
    return () => { live = false; clearTimeout(t) }
  }, [calm])
  useEffect(() => {
    if (!calm || !Map || !speed) return
    const t = setTimeout(() => setSpeed((v) => (v > 0.02 ? v - 0.02 : 0)), speed === SPEED ? 15000 : 160)
    return () => clearTimeout(t)
  }, [calm, Map, speed])
  // a pointer left resting on the map would keep it drawing
  const [touched, setTouched] = useState(true)
  useEffect(() => {
    if (!calm || !Map) return
    let t: ReturnType<typeof setTimeout>
    const move = () => { setTouched(true); clearTimeout(t); t = setTimeout(() => setTouched(false), 2500) }
    move()
    addEventListener('pointermove', move, { passive: true })
    return () => { clearTimeout(t); removeEventListener('pointermove', move) }
  }, [calm, Map])
  return Map && <span className="livemap"><Map color="#ffffff" lineCount={24} lineWidth={1.4} intro={false} elevation={1} speed={speed} morph={speed / 2} brightness={1} opacity={calm ? 0.6 : 0.8} trail={calm ? 0.1 : 0.3} mouseInteraction={touched} glow={0.08} hoverEffect="lift" clickEffect="peak" dpr={calm ? 1 : 1.5} /></span>
}
