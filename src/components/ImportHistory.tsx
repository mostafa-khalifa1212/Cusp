'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { plural } from '@/lib/format'
import { byLecture } from '@/lib/lectures'
import { browser } from '@/lib/supabase/client'
import type { ImportBatch } from '@/lib/types'
import { Sure } from './AdminLists'

type To = 'published' | 'draft' | 'archived' | 'deleted'
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Cairo' })
const said = (to: To, { changed, kept }: { changed: number; kept: number }) => to === 'deleted'
  ? [changed && `${plural(changed, 'question')} deleted.`, kept && `${plural(kept, 'question')} archived instead, because students already opened ${kept === 1 ? 'it' : 'them'}. Their statistics stay the same.`].filter(Boolean).join(' ')
  : `${plural(changed, 'question')} ${{ published: 'published', draft: 'now drafts', archived: 'archived' }[to]}.${kept ? ` ${kept} not finished, so not published.` : ''}`

/** What was imported and when. Each import can be published, taken offline, archived or deleted as one. */
export function ImportHistory({ items, last }: { items: ImportBatch[]; last?: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ id: string; ok: boolean; text: string } | null>(null)
  const change = async (id: string, to: To) => {
    setBusy(true); setMsg(null)
    const { data, error } = await (await browser()).rpc('change_import', { p_import: id, p_to: to })
    setBusy(false); setMsg({ id, ok: !error, text: error ? error.message : said(to, data) }); router.refresh()
  }
  if (!items.length) return <p className="soft">Nothing imported yet.</p>
  return <div className="qlist">{items.map((b, i) => {
    const left = b.published + b.draft + b.archived, away = left > 0 && b.archived === left
    const about = byLecture(b.topics.map((name) => ({ id: name, name }))).map((l) => (l.key ? [l.label, l.titles.join(', ')].filter(Boolean).join(' ') : l.topics.map((t) => t.name).join(', '))).join('; ')
    const Do = ({ to, label, children }: { to: To; label: string; children: string }) => <Sure label={label} disabled={busy} onYes={() => change(b.id, to)}>{children}</Sure>
    return <div key={b.id} className="batch stack">
      <div><p className="row" style={{ gap: 10 }}><b>{b.subject}</b>{i === 0 && !last && <span className="tag">Last import</span>}{!left ? <span className="tag off">Deleted</span> : <>{b.published > 0 && <span className="tag">{b.published} published</span>}{b.draft > 0 && <span className="tag gold">{plural(b.draft, 'draft')}</span>}{b.archived > 0 && <span className="tag off">{b.archived} archived</span>}</>}</p>
        {about && <p>{about}</p>}
        <p className="soft small">{plural(b.total, 'question')}, {when(b.created_at)}{b.by && `, ${b.by}`}</p></div>
      {left > 0 && <div className="row"><Link className="btn sm" href={`/admin/questions?import=${b.id}`}>See questions</Link>
        {(b.draft > 0 || away) && Do({ to: 'published', label: 'publish this import', children: 'Publish all' })}
        {(b.published > 0 || away) && Do({ to: 'draft', label: 'turn this import into drafts', children: 'Make drafts' })}
        {!away && Do({ to: 'archived', label: 'archive this import', children: 'Archive' })}
        {!(away && b.solved === left) && Do({ to: 'deleted', label: 'delete this import', children: 'Delete' })}</div>}
      {msg?.id === b.id && <p className={msg.ok ? 'okmsg' : 'err'} role="status">{msg.text}</p>}
    </div>
  })}</div>
}
