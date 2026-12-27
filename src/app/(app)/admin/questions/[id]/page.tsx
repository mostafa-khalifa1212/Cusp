import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { type EditorQuestion, QuestionEditor } from '@/components/QuestionEditor'
import { getSubjects, requireAdmin, server } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Edit question' }
export default async function Edit({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ subject?: string; topic?: string }> }) {
  await requireAdmin()
  const [{ id }, sp, subjects] = await Promise.all([params, searchParams, getSubjects()])
  if (id === 'new') return <QuestionEditor key="new" subjects={subjects} start={{ subject: sp.subject, topic: sp.topic }} />
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { data, error } = await (await server()).from('questions').select('id,subject_id,topic_id,type,status,stem,images,model_answer,explanation,options(id,body,is_correct,wrong_note)').eq('id', id).order('position', { referencedTable: 'options' }).maybeSingle<EditorQuestion>()
  if (error) throw new Error(error.message)
  if (!data) notFound()
  return <QuestionEditor key={id} subjects={subjects} q={data} />
}
