import { NextResponse } from 'next/server'
import { pushReady, quietKey, serverCall, SITE_URL } from '@/lib/notify'

/** The unsubscribe link in party emails. Works without signing in, because the link is signed. */
const check = (req: Request) => { const q = new URL(req.url).searchParams, u = q.get('u') ?? ''; return pushReady && /^[0-9a-f-]{36}$/i.test(u) && q.get('k') === quietKey(u) ? u : null }
// Mail apps send this by themselves when someone presses their own "Unsubscribe".
export async function POST(req: Request) {
  const u = check(req)
  if (!u) return NextResponse.json({ error: 'This link is not complete' }, { status: 400 })
  await serverCall('server_quiet', { p_user: u })
  const form = req.headers.get('accept')?.includes('text/html')
  return form ? page('<h1>Done</h1><p>You won’t get emails about party messages any more.</p>') : NextResponse.json({ ok: true })
}
// Opening the link only asks: mail scanners open every link they see.
export async function GET(req: Request) {
  return check(req) ? page('<h1>Stop party emails?</h1><p>You can turn them on again on your Account page.</p><form method="post"><button>Stop the emails</button></form>') : page('<h1>This link is not complete</h1><p>You can turn the emails off on your Account page.</p>', 400)
}
const page = (html: string, status = 200) => new NextResponse(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Cusp</title><style>body{font:18px/1.5 system-ui,sans-serif;color:#0e1230;background:#f6f3ec;max-width:30em;margin:15vh auto;padding:0 24px}button{font:inherit;font-weight:700;padding:12px 20px;border:0;border-radius:6px;background:#2438ff;color:#fff;cursor:pointer}a{color:#2438ff}</style>${html}<p><a href="${SITE_URL}/home">Open Cusp</a></p></html>`, { status, headers: { 'content-type': 'text/html; charset=utf-8' } })
