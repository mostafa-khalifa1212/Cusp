'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { CHECK, NEWS } from '@/lib/check'
import { ago } from '@/lib/format'
import { browser } from '@/lib/supabase/client'
import { useWhileVisible } from './Live'

type Item = { id: string; kind: 'news' | 'report' | 'badge' | 'party'; title: string; body: string; url: string | null; at: string; fresh: boolean }
const ICON: Record<Item['kind'], string> = {
  news: 'M4 10v4h3l8 4V6l-8 4zM18.500 9.500a4 4 0 0 1 0 5M8 14.500l1.500 5',
  report: 'M4.500 12.500l5 5L19.500 7',
  badge: 'M12 3.500l2.600 5.600 6 .7-4.500 4.100 1.200 6L12 16.900 6.700 19.900l1.200-6L3.400 9.800l6-.7z',
  party: 'M4 5.500h16v11H11l-4.500 3.500v-3.500H4z',
}
/** The bell: announcements, party messages, checked reports and won badges. Stays away until migration 0008 has run. */
export function News({ staff }: { staff: boolean }) {
  const path = usePathname(), panel = useRef<HTMLDivElement>(null)
  const [list, setList] = useState<Item[] | null>(null), [fresh, setFresh] = useState(0), [err, setErr] = useState('')
  const off = useRef(false), open = useRef(false)
  const load = useCallback(async () => {
    if (off.current) return
    try {
      const { data, error } = await (await browser()).rpc('my_news')
      if (error) { if (error.code === 'PGRST202') off.current = true; else if (open.current) setErr('The list didn’t load. Close this and try again.'); return }
      setErr(''); setList(data.items); setFresh(open.current ? 0 : data.fresh)
    } catch { if (open.current) setErr('The list didn’t load. Check your connection.') }
  }, [])
  useEffect(() => { void load() }, [path, load])
  useEffect(() => { const f = () => void load(); addEventListener(NEWS, f); addEventListener(CHECK, f); return () => { removeEventListener(NEWS, f); removeEventListener(CHECK, f) } }, [load])
  useWhileVisible(() => { if (!open.current) void load() }, 120_000)
  const toggle = async (now: boolean) => {
    open.current = now
    if (!now) { setList((all) => all && all.map((x) => ({ ...x, fresh: false }))); return }
    setErr(''); setFresh(0); await load()
    void (await browser()).rpc('news_seen').then(() => {}, () => {})
  }
  const remove = async (x: Item) => {
    if (!confirm(`Remove “${x.title}” from everyone’s list?`)) return
    const { error } = await (await browser()).rpc('unannounce', { p_id: Number(x.id.slice(1)) })
    if (error) setErr(error.message); else void load()
  }
  if (!list) return null
  const inside = (x: Item) => <><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICON[x.kind]} /></svg><span><b>{x.title}</b>{x.body && <span className="pre">{x.body}</span>}<small className="soft">{ago(x.at)}</small></span></>
  return <>
    <button type="button" className="icon" popoverTarget="news" aria-label={fresh ? `News, ${fresh} new` : 'News'} title="News">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 10a6 6 0 0 1 12 0c0 5 2 6.500 2 6.500H4S6 15 6 10z" fill={fresh ? 'var(--gold)' : 'none'} /><path d="M10 20a2.200 2.200 0 0 0 4 0" /></svg>
      {fresh > 0 && <i className="count" aria-hidden="true">{fresh > 9 ? '9+' : fresh}</i>}
    </button>
    <div id="news" popover="auto" ref={panel} className="badges news" role="dialog" aria-labelledby="news-h" onToggle={(e) => { void toggle(e.newState === 'open') }}>
      <h2 id="news-h">News</h2>
      {err && <p className="err" role="alert">{err}</p>}
      {!list.length ? <p className="soft">Nothing yet. New lectures, messages from your parties and the badges you win show up here.</p> : <ul>{list.map((x) => <li key={x.id} className={x.fresh ? 'fresh' : undefined}>
        {x.url === '#badges' ? <button type="button" className="item" onClick={() => { panel.current?.hidePopover(); document.getElementById('badges')?.showPopover() }}>{inside(x)}</button>
          : x.url ? <Link className="item" href={x.url} onClick={() => panel.current?.hidePopover()}>{inside(x)}</Link> : <div className="item">{inside(x)}</div>}
        {staff && x.kind === 'news' && <button type="button" className="link small" onClick={() => remove(x)}>Remove for everyone</button>}
      </li>)}</ul>}
    </div>
  </>
}
