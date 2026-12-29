import { after, NextResponse } from 'next/server'
import { alertError } from '@/lib/notify'
import { asUser, body, fail, str } from '@/lib/route'

export async function POST(req: Request) {
  const b = await body(req), message = str(b.message).slice(0, 500), detail = str(b.detail).slice(0, 4000), path = str(b.path).slice(0, 200)
  const { data, error } = await asUser('log_error', { p_message: message, p_detail: detail, p_path: path })
  if (error) return fail(error.message)
  if (data) after(() => alertError(message, detail, path))
  return NextResponse.json({ ok: true })
}
