import type { Metadata } from 'next'
import { SubjectList } from '@/components/AdminLists'
import { getEvents, getSubjects, requireAdmin } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Subjects' }
export default async function Subjects() { await requireAdmin(); const [subjects, events] = await Promise.all([getSubjects(), getEvents()]); return <div className="stack lg"><h1>Subjects and lectures</h1><SubjectList subjects={subjects} events={events} /></div> }
