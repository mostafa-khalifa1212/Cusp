import { after, NextResponse } from 'next/server'
import { alertStaff } from '@/lib/notify'
import { asUser, body, fail, str } from '@/lib/route'

export async function POST(req: Request) {
  const b = await body(req), id = str(b.id), note = str(b.note).trim()
  const { error } = await asUser('report_question', { p_question: id, p_note: note })
  if (error) return fail(error.code === '23514' ? 'Write a few words about what is wrong' : error.message)
  after(() => alertStaff(false, { title: 'A question was reported', body: note.slice(0, 300), url: `/admin/questions/${id}` }))
  return NextResponse.json({ ok: true })
}
