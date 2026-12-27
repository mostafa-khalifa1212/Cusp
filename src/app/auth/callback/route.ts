import { type NextRequest, NextResponse } from 'next/server'
import { server } from '@/lib/supabase/server'

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams, origin = req.nextUrl.origin
  const next = q.get('next') ?? ''
  const safe = /^\/(?![/\\])/.test(next) ? next : '/home' // only pages of this site
  const code = q.get('code')
  if (code) {
    const { error } = await (await server()).auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(new URL(safe, origin))
  }
  // The database refuses accounts from other emails, which arrives here as a failure to save the new user.
  const refused = /saving new user|cusp_not_allowed/i.test(q.get('error_description') ?? '')
  return NextResponse.redirect(new URL(`/login?error=${refused ? 'not-allowed' : 'failed'}`, origin))
}
