import type { Metadata } from 'next'
import { type Info, PracticeForm } from '@/components/PracticeForm'
import { getSubjects, tryCall } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Practice' }
export default async function Practice({ searchParams }: { searchParams: Promise<{ subject?: string; topic?: string; filter?: string }> }) {
  const [subjects, q, info] = await Promise.all([getSubjects(), searchParams, tryCall<NonNullable<Info>>('practice_info')])
  return <div className="stack lg"><h1>What are we solving?</h1><PracticeForm subjects={subjects.filter((s) => s.visible)} subject={q.subject} topic={q.topic} filter={q.filter} info={info} /></div>
}
