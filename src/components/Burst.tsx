'use client'
import { useEffect, useRef } from 'react'
import ClickSpark, { type ClickSparkHandle } from './reactbits/ClickSpark'

/** One burst of sparks when it appears, for a right answer. */
export function Burst() {
  const at = useRef<ClickSparkHandle>(null)
  useEffect(() => { const t = setTimeout(() => at.current?.spark(), 30); return () => clearTimeout(t) }, [])
  return <span className="burst"><ClickSpark ref={at} sparkColor={['#ffd21f', '#2438ff', '#0e1230']} sparkCount={14} sparkRadius={54} sparkSize={13} sparkWidth={3} /></span>
}
