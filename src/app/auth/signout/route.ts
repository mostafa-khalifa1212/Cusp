import { type NextRequest, NextResponse } from 'next/server'
import { server } from '@/lib/supabase/server'

export async function POST(req: NextRequest) {
  await (await server()).auth.signOut({ scope: 'local' })
  return NextResponse.redirect(new URL('/', req.nextUrl.origin), 303)
}
