'use client'
import { nth } from '@/lib/format'
import { useEffect, useRef, useState } from 'react'
import type { Card } from '@/lib/card'
import { Box } from './ui'

/** Makes a picture of a score or a streak for a story. It is drawn on this device: nothing is sent or published until the student does it. */
export function ShareCard({ card, children, className = 'btn' }: { card: Card; children: string; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null), file = useRef<File | null>(null)
  const [src, setSrc] = useState(''), [msg, setMsg] = useState(''), [phone, setPhone] = useState(false), [canCopy, setCanCopy] = useState(false)
  useEffect(() => () => { if (src) URL.revokeObjectURL(src) }, [src])
  const alt = card.kind === 'score' ? `${card.percent}% in ${card.subject}, ${card.line}` : card.kind === 'place' ? `${nth(card.place)} place on the Cusp weekly board` : `${card.days} days in a row on Cusp`
  const open = async () => {
    setMsg(''); dialog.current?.showModal()
    try {
      const blob = await (await import('@/lib/card')).drawCard(card, location.host)
      file.current = new File([blob], `cusp-${card.kind}.png`, { type: 'image/png' })
      setPhone(matchMedia('(pointer: coarse)').matches && typeof navigator.share === 'function')
      setCanCopy(typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function')
      setSrc(URL.createObjectURL(blob))
    } catch { setMsg('The picture could not be made. Close this and try again.') }
  }
  const send = async () => {
    const pic = { files: [file.current!] }, whole = Boolean(navigator.canShare?.(pic))
    // some browsers inside other apps can share a link but not a picture
    try { await navigator.share(whole ? pic : { title: 'Cusp', text: alt, url: location.origin }); if (!whole) setMsg('This browser can only share the link. To post the picture, save it first.') } catch (e) { if ((e as Error).name !== 'AbortError') setMsg('Sharing did not work here. Save the picture, then post it.') }
  }
  const copyPicture = async () => {
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': file.current! })]); setMsg('Picture copied. Paste it in a chat or a story.') } catch { setMsg('This browser did not allow copying. Save the picture instead.') }
  }
  const copy = () => navigator.clipboard.writeText(location.origin).then(() => setMsg('Link copied. Paste it in a link sticker.'), () => setMsg(`Copy it by hand: ${location.origin}`))
  return <>
    <button type="button" className={className} onClick={open}>{children}</button>
    <dialog ref={dialog} className="sharecard" aria-label="Share your picture"><Box className="stack">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt={alt} width={1080} height={1920} /> : <div className="blank">{!msg && 'Making your picture'}</div>}
      <div className="row">{src && phone && <button type="button" className="btn hot" onClick={send}>Share</button>}{src && <a className={phone ? 'btn' : 'btn hot'} href={src} download={`cusp-${card.kind}.png`}>Save picture</a>}{src && canCopy && <button type="button" className="btn" onClick={copyPicture}>Copy picture</button>}{src && <button type="button" className="btn" onClick={copy}>Copy link</button>}<button type="button" className="link push" onClick={() => dialog.current?.close()}>Close</button></div>
      <p className="small" role="status">{msg}</p>
    </Box></dialog>
  </>
}
