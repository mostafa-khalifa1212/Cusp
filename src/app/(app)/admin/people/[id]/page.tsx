import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Moderate } from '@/components/Moderate'
import { StatsView } from '@/components/StatsView'
import { Online } from '@/components/ui'
import { ago, stamp } from '@/lib/format'
import { call, requireAdmin, server, stillBanned } from '@/lib/supabase/server'
import { studyYear } from '@/lib/year'
import type { PersonDetail, Profile } from '@/lib/types'

export const metadata: Metadata = { title: 'Person' }
const VIA: Record<string, string> = { google: 'Google', azure: 'Microsoft' }
export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const [, { id }] = await Promise.all([requireAdmin(), params])
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const p = await call<PersonDetail | null>('admin_person', { p_user: id })
  if (!p) notFound()
  // null until migration 0005 has run
  const { data: ban } = await (await server()).from('profiles').select('*').eq('id', id).maybeSingle<Profile>()
  const via = p.providers.map((x) => VIA[x]).filter(Boolean).join(' and ')
  return (
    <div className="stack lg">
      <div className="stack"><p><Link className="link" href="/admin/people">All people</Link></p>
        <h1 style={{ overflowWrap: 'anywhere' }}>{p.name || p.email}</h1>
        <p style={{ overflowWrap: 'anywhere' }}>{p.email} {p.role !== 'student' && <span className="tag">{p.role === 'owner' ? 'Owner' : 'Admin'}</span>}</p>
        <p className="soft">{p.online ? <><Online on /> Online now</> : `Last online ${ago(p.last_seen)}`}, joined {stamp(p.joined)}{ban?.nickname && p.role === 'student' && `, nickname ${ban.nickname}`}{via && ` with ${via}`}{ban?.class_of && `, class of ${ban.class_of}${studyYear(ban.class_of) ? ` (year ${studyYear(ban.class_of)})` : ''}`}</p></div>
      <StatsView s={p.stats} own={false} />
      {ban?.ban_reason !== undefined && p.role === 'student' && <Moderate id={p.id} name={p.name || p.email} until={stillBanned(ban.banned_until)} reason={ban.ban_reason} />}
    </div>
  )
}
