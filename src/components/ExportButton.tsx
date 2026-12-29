'use client'
import { useState } from 'react'
import { toText } from '@/lib/import'
import { byLecture } from '@/lib/lectures'
import { browser } from '@/lib/supabase/client'
import type { QuestionDraft, Subject } from '@/lib/types'

/** Downloads one course as a text file that Import can read again: a backup of the questions. */
export function ExportButton({ subject }: { subject: Subject }) {
  const [state, setState] = useState('')
  const go = async () => {
    setState('Getting them')
    try {
      const db = await browser(), all: (QuestionDraft & { topic_id: string | null })[] = []
      for (let from = 0; ; from += 500) {
        const { data, error } = await db.from('questions').select('type,stem,topic_id,images,model_answer,explanation,options(body,is_correct,wrong_note)').eq('subject_id', subject.id).neq('status', 'archived').order('created_at').order('id').order('position', { referencedTable: 'options' }).range(from, from + 499)
        if (error) throw error
        all.push(...(data as typeof all)); if (data.length < 500) break
      }
      const order = byLecture(subject.topics).flatMap((l) => l.topics), at = new Map(order.map((t, i) => [t.id, i]))
      const text = toText(all.map((q, i) => ({ q, i })).sort((a, b) => (at.get(a.q.topic_id ?? '') ?? 1e6) - (at.get(b.q.topic_id ?? '') ?? 1e6) || a.i - b.i).map(({ q }) => ({ ...q, topic: order[at.get(q.topic_id ?? '') ?? -1]?.name })))
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
      a.download = `${subject.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${new Date().toISOString().slice(0, 10)}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000)
      setState('')
    } catch { setState('That didn’t work. Try again') }
  }
  return <button type="button" className="btn sm" onClick={go}>{state || `Download all of ${subject.name}`}</button>
}
