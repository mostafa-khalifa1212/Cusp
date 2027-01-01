import { NextResponse } from 'next/server'
import { push, pushReady, serverCall } from '@/lib/notify'
import { asUser, body, fail, str } from '@/lib/route'
import { getProfile } from '@/lib/supabase/server'

export const maxDuration = 60
/** An admin tells everyone about a new lecture. */
export async function POST(req: Request) {
  const me = await getProfile()
  if (!me?.active || me.banned_until || me.role === 'student') return fail('Admins only', 403)
  const b = await body(req), title = str(b.title).trim().slice(0, 80), text = str(b.text).trim().slice(0, 200), url = str(b.url)
  const year = Number(b.year) || null
  if (!title) return fail('Write a title first')
  const path = /^\/(?![/\\])/.test(url) ? url : '/home'
  const { error } = await asUser('announce', { p_title: title, p_body: text, p_url: path, p_year: year })
  const listed = !error // false before migration 0008: then it only goes to phones
  if (error && error.code !== 'PGRST202') return fail(error.message)
  if (!pushReady) return listed ? NextResponse.json({ sent: 0, listed }) : fail('Notifications are not switched on yet. SETUP.md says how.', 503)
  try {
    const sent = await push(await serverCall<string[]>('server_lecture_fans', year ? { p_year: year } : undefined), { title, body: text, url: path })
    return NextResponse.json({ sent, listed })
  } catch (e) { console.error('announce', e); return listed ? NextResponse.json({ sent: 0, listed }) : fail('Could not send it. Try again in a minute.', 500) }
}
