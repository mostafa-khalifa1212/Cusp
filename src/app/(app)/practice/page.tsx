import type { Metadata } from 'next'
import { PracticeForm } from '@/components/PracticeForm'
import { getSubjects } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Practice' }
export default async function Practice({ searchParams }: { searchParams: Promise<{ subject?: string; topic?: string }> }) {
  const [subjects, q] = await Promise.all([getSubjects(), searchParams])
  return <div className="stack lg"><h1>What are we solving?</h1><PracticeForm subjects={subjects.filter((s) => s.visible)} subject={q.subject} topic={q.topic} /></div>
}
