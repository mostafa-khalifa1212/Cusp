import { after, NextResponse } from 'next/server'
import { mailParty, push, pushReady, serverCall } from '@/lib/notify'
import { asUser, body, fail, str } from '@/lib/route'

type Audience = { party: string; party_id: string; by: string; body: string; users: string[] } | null
export const maxDuration = 60
export async function POST(req: Request) {
  const b = await body(req)
  const { data: id, error } = await asUser('party_say', { p_party: str(b.party), p_body: str(b.text) })
  if (error) return fail(error.message)
  if (pushReady) after(async () => {
    try {
      const a = await serverCall<Audience>('server_message_audience', { p_message: id })
      if (!a) return
      await push(a.users, { title: a.party, body: `${a.by}: ${a.body.slice(0, 160)}`, url: `/parties/${a.party_id}`, tag: a.party_id })
      await mailParty(id, a.party, a.party_id, a.by) // says so in the log before migration 0012
    } catch (e) { console.error('message', e) }
  })
  return NextResponse.json({ id })
}
