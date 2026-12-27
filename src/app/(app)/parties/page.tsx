import type { Metadata } from 'next'
import Link from 'next/link'
import { PartyForms } from '@/components/PartyForms'
import { Box } from '@/components/ui'
import { plural } from '@/lib/format'
import { call } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Parties' }
export default async function Parties() {
  const list = await call<{ id: string; name: string; members: number; week: number }[]>('my_parties')
  return (
    <div className="stack lg">
      <div className="stack"><h1>Study parties</h1><p style={{ maxWidth: '36em' }}>People in a party see each other’s name, streak and this week’s numbers. Nobody else can see yours.</p></div>
      {list.length > 0 && <Box className="qlist">{list.map((p) => <Link key={p.id} href={`/parties/${p.id}`}><h3 className="qs">{p.name}</h3><span className="soft">{plural(p.members, 'member')}, {plural(p.week, 'question')} this week</span></Link>)}</Box>}
      <PartyForms />
    </div>
  )
}
