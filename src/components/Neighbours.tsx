'use client'
import Link from 'next/link'
import { useState } from 'react'

export type Neighbour = { id: string; topic: string }
export type Around = { at: number; of: number; prev: Neighbour | null; next: Neighbour | null }

/** To the questions before and after this one in the same subject. The topic they are under shows on hover, or always on a touch screen. */
export function Neighbours({ around, unsaved }: { around: Around; unsaved: () => boolean }) {
  const [sure, setSure] = useState<string | null>(null)
  const go = (to: Neighbour | null, name: 'Previous' | 'Next') => {
    const text = name === 'Next' ? 'Next →' : '← Previous'
    return to ? <span className="hint-on"><Link className={`btn sm${sure === name ? ' warn' : ''}`} href={`/admin/questions/${to.id}`} aria-label={`${sure === name ? 'Leave without saving and open the' : ''} ${name.toLowerCase()} question, under ${to.topic}`.trim()} onBlur={() => setSure(null)}
      onClick={(e) => { if (sure !== name && unsaved() && !(e.metaKey || e.ctrlKey || e.shiftKey)) { e.preventDefault(); setSure(name) } }}>{sure === name ? 'Leave without saving?' : text}</Link><span className="bubble" aria-hidden="true">{to.topic}</span></span>
      : <span className="hint-on"><button type="button" className="btn sm" disabled>{text}</button></span>
  }
  return <nav className="row around" aria-label="Other questions in this subject">{go(around.prev, 'Previous')}<span className="soft small">{around.at} of {around.of}</span>{go(around.next, 'Next')}</nav>
}
