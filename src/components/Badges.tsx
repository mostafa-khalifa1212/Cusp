'use client'
import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { badges, type Badge } from '@/lib/badges'
import { browser } from '@/lib/supabase/client'
import type { Stats } from '@/lib/types'

const StickerPeel = dynamic(() => import('./reactbits/StickerPeel'), { ssr: false })
const MAX = 3
/** x and y are the middle of the sticker, as a share of the window, so it stays put on any screen size. */
type Stuck = { id: string; x: number; y: number }
const art = (id: string) => `/badges/${id}.svg`
const SPOTS = [[0.9, 0.84], [0.9, 0.62], [0.9, 0.4]]

function Sticker({ s, tilt, size, onMove }: { s: Stuck; tilt: number; size: number; onMove: (x: number, y: number) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const later = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [start] = useState(() => ({ x: (s.x - 0.5) * innerWidth, y: (s.y - 0.5) * innerHeight }))
  useEffect(() => () => clearTimeout(later.current), [])
  // it can glide a little after you let go, so look where it stopped
  const dropped = () => { clearTimeout(later.current); later.current = setTimeout(() => { const r = box.current?.querySelector('.sticker-peel')?.getBoundingClientRect(); if (r) onMove((r.x + r.width / 2) / innerWidth, (r.y + r.height / 2) / innerHeight) }, 1500) }
  return <div className="stuck" ref={box}><StickerPeel imageSrc={art(s.id)} width={size} rotate={tilt} initialPosition={start} curlRadius={8} onDragStart={() => clearTimeout(later.current)} onDragEnd={dropped} /></div>
}

export function Badges({ user }: { user: string }) {
  const key = `cusp-stickers-${user}`
  const panel = useRef<HTMLDivElement>(null)
  const [list, setList] = useState<Badge[] | null>(null)
  const [err, setErr] = useState('')
  const [stuck, setStuck] = useState<Stuck[] | null>(null) // null until the browser has been asked
  useEffect(() => {
    let v: unknown
    try { v = JSON.parse(localStorage.getItem(key) ?? '[]') } catch { /* nothing saved */ }
    setStuck(Array.isArray(v) ? v.filter((s) => /^[a-z0-9-]+$/.test(s?.id) && s.x >= 0 && s.x <= 1 && s.y >= 0 && s.y <= 1).slice(-MAX) : [])
  }, [key])
  const save = (f: (all: Stuck[]) => Stuck[]) => setStuck((all) => { const v = f(all ?? []); try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* lasts until the tab closes */ } return v })
  const load = async () => {
    setErr('')
    try { const { data, error } = await (await browser()).rpc('my_stats'); if (error) throw error; setList(badges(data as Stats)) } catch { setErr('Your badges didn’t load. Close this and try again.') }
  }
  const pick = (id: string) => {
    // the oldest one drops off when there are already three
    save((all) => {
      if (all.some((s) => s.id === id)) return all.filter((s) => s.id !== id)
      const kept = all.slice(-(MAX - 1)), [x, y] = SPOTS.find(([a, b]) => !kept.some((s) => Math.hypot(s.x - a, s.y - b) < 0.12)) ?? SPOTS[0]
      return [...kept, { id, x, y }]
    })
    panel.current?.hidePopover()
  }
  const out = (id: string) => (stuck ?? []).some((s) => s.id === id)
  const got = list?.filter((b) => b.have >= b.need).length
  return (
    <>
      <button type="button" className="icon" popoverTarget="badges" aria-label="Badges" title="Badges">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20.500 12.500A8.700 8.700 0 1 1 11.500 3.500c0 5 4 9 9 9z" fill="var(--gold)" /><path d="M11.500 3.500l9 9" /></svg>
      </button>
      <div id="badges" popover="auto" ref={panel} className="badges" role="dialog" aria-labelledby="badges-h" onToggle={(e) => { if (e.newState === 'open') void load() }}>
        <div className="row"><h2 id="badges-h">Badges</h2>{list && <span className="soft push">{got} of {list.length}</span>}</div>
        <p className="soft small">Tap one to stick it on your screen, then drag it anywhere. You can have {MAX} at a time, and a new one replaces the oldest. Tap it here again to take it off.</p>
        {err ? <p className="err" role="alert">{err}</p> : !list ? <p role="status">Getting your badges</p> : <ul>{list.map((b) => {
          const won = b.have >= b.need
          return <li key={b.id}><button type="button" disabled={!won} aria-pressed={won ? out(b.id) : undefined} onClick={() => pick(b.id)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={art(b.id)} alt="" width={76} height={76} /><b>{b.name}</b><small>{won ? (out(b.id) ? 'On your screen' : 'Tap to stick') : b.need > 1 ? `${b.how}, ${b.have}/${b.need}` : b.how}</small>
          </button></li>
        })}</ul>}
      </div>
      {stuck && stuck.length > 0 && createPortal(<div className="stickers" aria-hidden="true">{stuck.map((s) => <Sticker key={s.id} s={s} tilt={[-9, 7, -4][s.id.length % 3]} size={innerWidth < 760 ? 76 : 112} onMove={(x, y) => save((all) => all.map((o) => (o.id === s.id ? { ...o, x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) } : o)))} />)}</div>, document.body)}
    </>
  )
}
