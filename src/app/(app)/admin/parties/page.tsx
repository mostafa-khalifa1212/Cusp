import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AutoRefresh } from '@/components/Live'
import { Box, Online } from '@/components/ui'
import { ago, plural, stamp } from '@/lib/format'
import { requireAdmin, tryCall } from '@/lib/supabase/server'
import type { PartyRow } from '@/lib/types'

export const metadata: Metadata = { title: 'Parties' }
export default async function Parties({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const [me, sp] = await Promise.all([requireAdmin(), searchParams])
  if (me.role !== 'owner') notFound()
  const all = await tryCall<PartyRow[]>('owner_parties')
  const q = String(sp.q ?? '').trim(), find = q.toLowerCase()
  const list = all?.filter((p) => !find || [p.name, ...p.members.flatMap((m) => [m.name, m.email])].some((x) => x.toLowerCase().includes(find)))
  return (
    <div className="stack lg">
      <AutoRefresh />
      <h1>Parties</h1>
      {!all || !list ? <p>This page needs the newest database file, 0005. Run it in Supabase, then open this page again.</p> : <>
        <form className="row"><input className="field" type="search" name="q" aria-label="Search parties" placeholder="Party, name or email" defaultValue={q} style={{ flex: '1 1 200px', width: 'auto', maxWidth: 420 }} /><button className="btn">Search</button></form>
        <p className="soft">{q ? `${list.length} of ${plural(all.length, 'party', 'parties')}` : `${plural(all.length, 'party', 'parties')}, ${plural(new Set(all.flatMap((p) => p.members.map((m) => m.id))).size, 'person', 'people')} in them`}. Only an owner sees this page. Messages stay private to each party.</p>
        <div className="grid2">{list.map((p) => <Box className="stack" key={p.id}>
          <div><h2 style={{ overflowWrap: 'anywhere' }}>{p.name}</h2><p className="soft small">{plural(p.members.length, 'member')}, started {stamp(p.created)}, {p.last_message ? `${plural(p.messages, 'message')}, last ${ago(p.last_message)}` : 'no messages'}</p></div>
          <table><tbody>{p.members.map((m) => <tr key={m.id}><td style={{ overflowWrap: 'anywhere' }}><Link href={`/admin/people/${m.id}`}><b>{m.name}</b></Link> {m.id === p.owner && <span className="tag">Party owner</span>}<br /><span className="soft small">{m.email}</span></td><td className="n">{m.online ? <><Online on /> Online</> : ago(m.last_seen)}</td></tr>)}</tbody></table>
        </Box>)}</div></>}
    </div>
  )
}
