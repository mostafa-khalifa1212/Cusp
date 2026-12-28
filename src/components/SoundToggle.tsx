'use client'
import { useSound } from '@/lib/sound'

export function SoundToggle() {
  const [on, flip] = useSound()
  return <button type="button" className="btn sm" aria-pressed={on} onClick={flip}>{on ? 'Sound on' : 'Sound off'}</button>
}
