'use client'
import { useEffect } from 'react'
import { cue, useSound, warmUp } from '@/lib/sound'

const CLICKS = 'button, .btn, .big, nav a, input[type=radio], input[type=checkbox]'
/** The volume icon. While sound is on it also gives every button its click. */
export function SoundButton() {
  const [on, flip] = useSound()
  useEffect(() => {
    if (!on) return
    warmUp()
    const click = (e: MouseEvent) => { if ((e.target as Element).closest?.(CLICKS)) cue('press') }
    document.addEventListener('click', click)
    return () => document.removeEventListener('click', click)
  }, [on])
  return (
    <button type="button" className="icon" aria-pressed={on} aria-label="Sound" title={on ? 'Sound is on' : 'Sound is off'} onClick={flip}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 9.500v5h3.500L12.500 19V5L7.500 9.500z" fill="currentColor" />
        {on ? <path d="M16 9a4.200 4.200 0 0 1 0 6M18.800 6.200a8.200 8.200 0 0 1 0 11.600" /> : <path d="M16.500 9.500l5 5M21.500 9.500l-5 5" />}
      </svg>
    </button>
  )
}
