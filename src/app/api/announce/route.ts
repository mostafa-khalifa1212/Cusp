import { NextResponse } from 'next/server'
import { push, pushReady, serverCall } from '@/lib/notify'
import { body, fail, str } from '@/lib/route'
import { getProfile } from '@/lib/supabase/server'

export const maxDuration = 60
/** An admin tells everyone about a new lecture. */
export async function POST(req: Request) {
  const me = await getProfile()
  if (!me?.active || me.banned_until || me.role === 'student') return fail('Admins only', 403)
  if (!pushReady) return fail('Notifications are not switched on yet. SETUP.md says how.', 503)
  const b = await body(req), title = str(b.title).trim().slice(0, 80), text = str(b.text).trim().slice(0, 200), url = str(b.url)
  const year = Number(b.year) || null
  if (!title) return fail('Write a title first')
  try {
    const sent = await push(await serverCall<string[]>('server_lecture_fans', year ? { p_year: year } : undefined), { title, body: text, url: /^\/(?![/\\])/.test(url) ? url : '/home' })
    return NextResponse.json({ sent })
  } catch (e) { console.error('announce', e); return fail('Could not send it. Try again in a minute.', 500) }
}
