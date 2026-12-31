'use client'
import { useState } from 'react'
import { SITE } from '@/lib/config'

const LANGS = [['ar', 'العربية', 'شغّل الفيديو'], ['en', 'English', 'Play the video']] as const
/** The id inside any kind of YouTube link. */
const id = (link: string) => link.match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live)\/)([\w-]{11})/)?.[1]

/** One minute about Cusp, in Arabic or English. YouTube loads only after a press, so the page stays fast. */
export function Showcase() {
  const list = LANGS.flatMap(([lang, name, play]) => { const v = id(SITE.videos[lang]); return v ? [{ lang, name, play, v }] : [] })
  const [lang, setLang] = useState<string>(list[0]?.lang ?? ''), [on, setOn] = useState(false)
  const now = list.find((x) => x.lang === lang)
  if (!now) return null
  return (
    <section className="wrap sect showcase">
      <div className="row"><h2>See it in one minute</h2>{list.length > 1 && <div className="switch" role="group" aria-label="Video language">{list.map((x) => <button type="button" key={x.lang} lang={x.lang} aria-pressed={x.lang === lang} onClick={() => setLang(x.lang)}>{x.name}</button>)}</div>}</div>
      <div className="video">{on ? <iframe key={now.v} src={`https://www.youtube-nocookie.com/embed/${now.v}?autoplay=1&rel=0&playsinline=1`} title={`Cusp in one minute, ${now.name}`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
        : <button type="button" onClick={() => setOn(true)}><img src="/art/video.webp" alt="" width={1280} height={720} loading="lazy" /><span className="play" lang={now.lang}><svg width="18" height="20" viewBox="0 0 18 20" aria-hidden="true"><path d="M1 1l16 9-16 9z" fill="currentColor" /></svg>{now.play}</span></button>}</div>
    </section>
  )
}
