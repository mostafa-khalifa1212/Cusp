import { type NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { SUPABASE_KEY, SUPABASE_URL, configured } from './lib/supabase/env'

const OPEN = ['/login', '/auth/callback', '/auth/signout', '/api/cron/reminders', '/api/quiet']

/** Keeps the sign-in fresh and sends signed-out visitors to the login page. The database enforces every permission itself. */
export async function proxy(req: NextRequest) {
  req.headers.set('x-path', req.nextUrl.pathname) // for pages that send you away and back
  let res = NextResponse.next({ request: req })
  let signedIn = false
  if (configured) {
    const db = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (list) => {
          list.forEach((c) => req.cookies.set(c.name, c.value))
          res = NextResponse.next({ request: req })
          list.forEach((c) => res.cookies.set(c.name, c.value, c.options))
        },
      },
    })
    signedIn = Boolean((await db.auth.getClaims()).data?.claims)
  }
  const path = req.nextUrl.pathname
  if (!signedIn && !OPEN.includes(path)) {
    if (path.startsWith('/api/')) return NextResponse.json({ error: 'You need to sign in' }, { status: 401 })
    const to = req.nextUrl.clone()
    to.pathname = '/login'
    to.search = `?next=${encodeURIComponent(path)}`
    const go = NextResponse.redirect(to)
    res.cookies.getAll().forEach((c) => go.cookies.set(c))
    return go
  }
  return res
}
export const config = { matcher: ['/((?!$|privacy$|terms$|_next/|art/|fonts/|.*\\.(?:ico|svg|png|webp|woff2|txt|js|html|webmanifest)$).*)'] }
