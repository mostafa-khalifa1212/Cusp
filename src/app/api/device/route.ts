import { after, NextResponse } from 'next/server'
import { push, pushKeys, pushReady } from '@/lib/notify'
import { asUser, body, fail, str } from '@/lib/route'
import { getProfile } from '@/lib/supabase/server'

export async function GET() {
  if (!pushReady) return fail('Notifications are not switched on yet', 503)
  try { return NextResponse.json({ key: (await pushKeys()).publicKey }) } catch (e) { console.error('push keys', e); return fail('Notifications are not ready yet', 503) }
}
/** Remembers this phone or browser, and says hello on it so the person can see that it works. */
export async function POST(req: Request) {
  const me = await getProfile()
  if (!me) return fail('You need to sign in', 401)
  const b = await body(req), keys = (b.keys ?? {}) as Record<string, unknown>
  const { error } = await asUser('add_device', { p_endpoint: str(b.endpoint), p_p256dh: str(keys.p256dh), p_auth: str(keys.auth) })
  if (error) return fail(error.code === '23514' ? 'This browser’s notifications are not supported' : error.message)
  after(() => push([me.id], { title: 'Notifications are on', body: 'This is how Cusp will remind you.', url: '/home', tag: 'hello' }).catch((e) => console.error('push', e)))
  return NextResponse.json({ ok: true })
}
