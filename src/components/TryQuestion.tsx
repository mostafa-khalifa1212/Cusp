'use client'
import { useState } from 'react'
import { QuestionCard } from './QuestionCard'
import { cue } from '@/lib/sound'
import type { Question } from '@/lib/types'
import { SoundToggle } from './SoundToggle'
import { Box } from './ui'

const NOTES: Record<string, string> = {
  a: 'Close. Five is a warm-up, so the day stays unmarked.',
  c: 'That works too, but ten was already enough.',
  d: 'Rest is allowed. It just does not count as a day.',
}
const BASE: Question = {
  id: 'demo', type: 'mcq', stem: 'How many questions a day keep your streak alive?', images: [], subject: 'How Cusp works', topic: null, flagged: false, answer: null, reveal: null,
  options: [{ id: 'a', body: 'Five' }, { id: 'b', body: 'Ten' }, { id: 'c', body: 'Fifty' }, { id: 'd', body: 'None, just think about studying' }],
}
export function TryQuestion() {
  const [pick, setPick] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const q: Question = done && pick ? { ...BASE, answer: { option_id: pick, text: '', time_ms: 0 }, reveal: { is_correct: pick === 'b', correct_option_id: 'b', wrong_note: NOTES[pick] ?? null, explanation: 'Any ten questions, from any subject, before midnight in Cairo.', model_answer: '' } } : BASE
  return (
    <Box className="q">
      <QuestionCard q={q} pick={pick} onPick={(id) => { cue('press'); setPick(id) }} burst />
      <div className="row">
        {done ? <button type="button" className="btn" onClick={() => { setDone(false); setPick(null) }}>Try again</button>
          : <button type="button" className="btn hot" disabled={!pick} onClick={() => { cue(pick === 'b' ? 'right' : 'wrong'); setDone(true) }}>Check answer</button>}
        <span className="push"><SoundToggle /></span>
      </div>
    </Box>
  )
}
