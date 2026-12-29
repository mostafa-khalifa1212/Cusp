import { NextResponse } from 'next/server'
import { plural } from '@/lib/format'
import { type Note, push, pushReady, serverCall } from '@/lib/notify'

export const maxDuration = 60
type Row = { user: string; left: number; streak: number; due: number; open: { id: string; subject: string | null; answered: number; total: number } | null }
const words = (r: Row): Note => {
  const keep = r.streak ? `${plural(r.left, 'more question')} today keeps your ${r.streak}-day streak.` : ''
  if (r.open) return { title: `Carry on with ${r.open.subject ?? 'your session'}?`, body: `You stopped at ${r.open.answered} of ${r.open.total}. ${keep}`.trim(), url: `/session/${r.open.id}`, tag: 'remind' }
  if (r.due) return { title: `${plural(r.due, 'question')} to review`, body: `You got ${r.due === 1 ? 'it' : 'them'} wrong before. ${keep || 'See if you remember now.'}`, url: '/practice?filter=due', tag: 'remind' }
  return { title: 'Time for a few questions?', body: keep || `${plural(r.left, 'question')} today starts a new streak.`, url: '/practice', tag: 'remind' }
}
/** Vercel opens this every afternoon (vercel.json). The database allows it once a day, after 5 pm in Cairo, so nobody else can make it send twice. */
export async function GET() {
  if (!pushReady) return NextResponse.json({ sent: 0 })
  const rows = await serverCall<Row[]>('server_reminders'), by = new Map(rows.map((r) => [r.user, words(r)]))
  return NextResponse.json({ sent: await push([...by.keys()], (u) => by.get(u)!) })
}
