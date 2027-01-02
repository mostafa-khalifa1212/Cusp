import { after, NextResponse } from 'next/server'
import { push, pushReady, serverCall } from '@/lib/notify'
import { asUser, body, fail, str } from '@/lib/route'
import { getProfile } from '@/lib/supabase/server'

/** Joins a party by its code, and tells the owner's phone. */
export async function POST(req: Request) {
  const me = await getProfile()
  if (!me) return fail('You need to sign in', 401)
  const { data: id, error } = await asUser('join_party', { p_code: str((await body(req)).code) })
  if (error) return fail(error.message)
  if (pushReady) after(async () => {
    try {
      const a = await serverCall<{ owner: string; party: string; by: string } | null>('server_party_joined', { p_party: id, p_user: me.id })
      if (a) await push([a.owner], { title: a.party, body: `${a.by} joined your party. Say hello!`, url: `/parties/${id}`, tag: `join-${id}` })
    } catch (e) { console.error('join', e) } // also before migration 0012
  })
  return NextResponse.json({ id })
}
