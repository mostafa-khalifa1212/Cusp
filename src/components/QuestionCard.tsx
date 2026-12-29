'use client'
import { Burst } from './Burst'
import { ClassMap, ModelAnswer } from './ModelAnswer'
import { keyPoints, splitStem } from '@/lib/points'
import { imageUrl } from '@/lib/supabase/env'
import type { Question } from '@/lib/types'

const L = 'ABCDEFGH'
type Props = {
  q: Question; pick?: string | null; onPick?: (id: string) => void
  text?: string; onText?: (t: string) => void
  cut?: string[]; onCut?: (id: string) => void
  /** Sparks on the right answer, just after it was given. */
  burst?: boolean
  /** The key points a student ticked in the model answer. */
  ticks?: number[] | null; onTick?: (t: number[]) => void
}
/** One question, before or after it is answered. Used while solving, in results and in the admin preview. */
export function QuestionCard({ q, pick = q.answer?.option_id ?? null, onPick, text = q.answer?.text ?? '', onText, cut = [], onCut, burst, ticks = q.reveal?.marks, onTick }: Props) {
  const r = q.reveal, { text: stem, map } = splitStem(q.stem)
  return (
    <div className="q">
      <p className="stem pre">{stem}</p>
      {map && !r && <ClassMap lines={keyPoints(map).lines} covered />}
      {q.images.length > 0 && <div className="pics">{q.images.map((src, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <a key={src} href={imageUrl(src)} target="_blank" rel="noopener noreferrer"><img src={imageUrl(src)} alt={`Picture ${i + 1} for this question`} /></a>
      ))}</div>}
      {q.type === 'mcq' ? (
        <div className="opts" role="radiogroup" aria-label="Options">
          {q.options.map((o, i) => {
            const right = r?.correct_option_id === o.id, wrong = Boolean(r) && pick === o.id && !right
            return (
              <div className="optrow" key={o.id}>
                <label className={`opt${r ? ' done' : ''}${right ? ' right' : ''}${wrong ? ' wrong' : ''}${!r && cut.includes(o.id) ? ' cut' : ''}`}>
                  <input type="radio" name={`q-${q.id}`} checked={pick === o.id} disabled={Boolean(r) || !onPick} onChange={() => onPick?.(o.id)} />
                  <b>{L[i]}</b><span>{o.body}</span>
                  {right && <em>{pick === o.id ? 'Correct' : 'Correct answer'}</em>}{wrong && <em>Your answer</em>}{burst && right && pick === o.id && <Burst />}
                </label>
                {onCut && !r && (
                  <button type="button" className="cutb" aria-pressed={cut.includes(o.id)} aria-label={`Cross out ${L[i]}`} title="Cross out" onClick={() => onCut(o.id)}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M4 12h16M8 7.500C8 5 16 4.500 16 7.500M8 16.500c0 3 8 3 8-.5" /></svg>
                  </button>
                )}
              </div>
            )
          })}
        </div>
      ) : r ? (
        <div className="mine"><h3>Your answer</h3><p className="pre">{text || 'Not answered'}</p></div>
      ) : (
        <label className="lbl">Your answer<textarea className="field" rows={8} maxLength={10000} value={text} readOnly={!onText} onChange={(e) => onText?.(e.target.value)} /></label>
      )}
      {r && (
        <div className="stack" aria-live="polite">
          {q.type === 'mcq' && !r.is_correct && r.wrong_note && <p className="why pre"><b>Why not that one? </b>{r.wrong_note}</p>}
          {q.type !== 'mcq' && <div className="expl"><h3>Model answer</h3>{onTick && <p className="small" style={{ marginBottom: 8 }}>Tick each point that is in your answer.</p>}<ModelAnswer src={r.model_answer} ticks={ticks} onTick={onTick} /></div>}
          {r.explanation && <div className="expl"><h3>Explanation</h3><p className="pre">{r.explanation}</p></div>}
        </div>
      )}
    </div>
  )
}
