import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Results } from '@/components/Results'
import { Runner } from '@/components/Runner'
import { SolveTour } from '@/components/Tour'
import { getProfile, server } from '@/lib/supabase/server'
import type { Session } from '@/lib/types'

export const metadata: Metadata = { title: 'Solving' }
export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { data, error } = await (await server()).rpc('get_session', { p_session: id })
  if (error?.code === 'P0002') notFound()
  if (error) throw new Error(error.message)
  const s = data as Session
  return s.finished_at ? <Results s={s} /> : <><Runner s={s} />{s.mode === 'study' && <SolveTour user={(await getProfile())!.id} />}</>
}
