import type { Metadata } from 'next'
import { SubjectList } from '@/components/AdminLists'
import { getSubjects, requireAdmin } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Subjects' }
export default async function Subjects() { await requireAdmin(); return <div className="stack lg"><h1>Subjects and topics</h1><SubjectList subjects={await getSubjects()} /></div> }
