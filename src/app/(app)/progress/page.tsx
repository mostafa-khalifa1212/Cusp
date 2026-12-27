import type { Metadata } from 'next'
import { StatsView } from '@/components/StatsView'
import { getStats } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Progress' }
export default async function Progress() {
  return <div className="stack lg"><h1>Your progress</h1><StatsView s={await getStats()} /></div>
}
