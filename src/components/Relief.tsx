'use client'
import { type ComponentType, useEffect, useState } from 'react'
import type { TopographyProps } from './reactbits/Topography'

/** The moving contour map. The printed lines are there from the start; this replaces them once the page is idle. */
export function LiveMap() {
  const [Map, setMap] = useState<ComponentType<TopographyProps> | null>(null)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return
    if (!document.createElement('canvas').getContext('webgl2')) return
    let live = true
    const go = () => import('./reactbits/Topography').then((m) => { if (live) setMap(() => m.default) }, () => {})
    const t = setTimeout(go, 600)
    return () => { live = false; clearTimeout(t) }
  }, [])
  return Map && <span className="livemap"><Map color="#ffffff" lineCount={24} lineWidth={1.4} intro={false} elevation={1} speed={0.22} brightness={1} opacity={0.8} glow={0.08} hoverEffect="lift" clickEffect="peak" dpr={1.5} /></span>
}
