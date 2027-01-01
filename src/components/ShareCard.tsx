'use client'
import { useEffect, useRef, useState } from 'react'
import type { Card } from '@/lib/card'
import { Box } from './ui'

/** Makes a picture of a score or a streak for a story. It is drawn on this device: nothing is sent or published until the student does it. */
export function ShareCard({ card, children, className = 'btn' }: { card: Card; children: string; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null), file = useRef<File | null>(null)
  const [src, setSrc] = useState(''), [msg, setMsg] = useState(''), [canSend, setCanSend] = useState(false)
  useEffect(() => () => { if (src) URL.revokeObjectURL(src) }, [src])
  const open = async () => {
    setMsg(''); dialog.current?.showModal()
    try {
      const blob = await (await import('@/lib/card')).drawCard(card, location.host)
      file.current = new File([blob], `cusp-${card.kind}.png`, { type: 'image/png' })
      setCanSend(matchMedia('(pointer: coarse)').matches && Boolean(navigator.canShare?.({ files: [file.current] })))
      setSrc(URL.createObjectURL(blob))
    } catch { setMsg('The picture could not be made. Close this and try again.') }
  }
  const send = async () => {
    try { await navigator.share({ files: [file.current!] }) } catch (e) { if ((e as Error).name !== 'AbortError') { setCanSend(false); setMsg('Sharing did not work here. Save the picture, then post it.') } }
  }
  const copy = () => navigator.clipboard.writeText(location.origin).then(() => setMsg('Link copied. Paste it in a link sticker.'), () => setMsg(`Copy it by hand: ${location.origin}`))
  return <>
    <button type="button" className={className} onClick={open}>{children}</button>
    <dialog ref={dialog} className="sharecard" aria-label="Share your picture"><Box className="stack">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt={card.kind === 'score' ? `${card.percent}% in ${card.subject}, ${card.line}` : `${card.days} days in a row on Cusp`} width={1080} height={1920} /> : <div className="blank">{!msg && 'Making your picture'}</div>}
      <div className="row">{src && canSend && <button type="button" className="btn hot" onClick={send}>Share</button>}{src && <a className={canSend ? 'btn' : 'btn hot'} href={src} download={`cusp-${card.kind}.png`}>Save picture</a>}{src && <button type="button" className="btn" onClick={copy}>Copy link</button>}<button type="button" className="link push" onClick={() => dialog.current?.close()}>Close</button></div>
      <p className="small" role="status">{msg}</p>
    </Box></dialog>
  </>
}
