import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { type EditorQuestion, QuestionEditor } from '@/components/QuestionEditor'
import { type Numbers, QuestionNumbers } from '@/components/QuestionNumbers'
import type { Around } from '@/components/Neighbours'
import { byLecture } from '@/lib/lectures'
import { getSubjects, requireAdmin, server, tryCall } from '@/lib/supabase/server'
import type { Subject } from '@/lib/types'

export const metadata: Metadata = { title: 'Edit question' }
/** Where a question stands in its subject: lecture by lecture, topic by topic, in the order they were written. Archived ones are passed over. */
async function around(id: string, subject: Subject | undefined): Promise<Around | null> {
  if (!subject) return null
  const db = await server(), SIZE = 1000 // the most the database hands over at once
  const page = (n: number) => db.from('questions').select('id,topic_id', { count: 'exact' }).eq('subject_id', subject.id).or(`status.neq.archived,id.eq.${id}`).order('created_at').order('id').range(n * SIZE, (n + 1) * SIZE - 1)
  const first = await page(0)
  const rest = await Promise.all(Array.from({ length: Math.max(0, Math.ceil((first.count ?? 0) / SIZE) - 1) }, (_, i) => page(i + 1)))
  if (first.error || rest.some((r) => r.error)) return null // the editor works without it
  const topics = byLecture(subject.topics).flatMap((l) => l.topics), rank = new Map(topics.map((t, i) => [t.id, i]))
  const all = [first, ...rest].flatMap((r) => r.data ?? []).sort((a, b) => (rank.get(a.topic_id) ?? Infinity) - (rank.get(b.topic_id) ?? Infinity) || 0)
  const at = all.findIndex((x) => x.id === id), name = (x?: { id: string; topic_id: string }) => (x ? { id: x.id, topic: topics[rank.get(x.topic_id) ?? -1]?.name ?? 'No topic' } : null)
  return at < 0 ? null : { at: at + 1, of: all.length, prev: name(all[at - 1]), next: name(all[at + 1]) }
}
export default async function Edit({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ subject?: string; topic?: string }> }) {
  await requireAdmin()
  const [{ id }, sp, subjects] = await Promise.all([params, searchParams, getSubjects()])
  if (id === 'new') return <QuestionEditor key="new" subjects={subjects} start={{ subject: sp.subject, topic: sp.topic }} />
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { data, error } = await (await server()).from('questions').select('id,subject_id,topic_id,type,status,stem,images,model_answer,explanation,options(id,body,is_correct,wrong_note)').eq('id', id).order('position', { referencedTable: 'options' }).maybeSingle<EditorQuestion>()
  if (error) throw new Error(error.message)
  if (!data) notFound()
  const [near, n] = await Promise.all([around(id, subjects.find((s) => s.id === data.subject_id)), tryCall<Numbers>('question_numbers', { p_question: id })]) // no numbers before migration 0009
  return <QuestionEditor key={id} subjects={subjects} q={data} around={near}>{n && <QuestionNumbers id={id} type={data.type} n={n} />}</QuestionEditor>
}
