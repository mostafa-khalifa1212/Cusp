import type { Metadata } from 'next'
import { PartyForms } from '@/components/PartyForms'
import { type Party, PartyList } from '@/components/PartyList'
import { call } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Parties' }
export default async function Parties() {
  const list = await call<Party[]>('my_parties')
  return (
    <div className="stack lg">
      <div className="stack"><h1>Study parties</h1><p style={{ maxWidth: '36em' }}>People in a party see each other’s name, streak and this week’s numbers, and can write to each other. Other students can’t, except for the top 3 on the weekly board.</p></div>
      {list.length > 0 && <PartyList list={list} />}
      <PartyForms />
    </div>
  )
}
