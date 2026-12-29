'use client'
import { Fragment } from 'react'
import { keyPoints, type Line } from '@/lib/points'

/** The model answer, one key point on each line. With `onTick` the points can be ticked; with only `ticks` it shows what was ticked. */
export function ModelAnswer({ src, ticks, onTick }: { src: string; ticks?: number[] | null; onTick?: (t: number[]) => void }) {
  const { lines } = keyPoints(src), on = new Set(ticks ?? [])
  const mark = (l: Line) => l.point === null ? null : onTick
    ? <input type="checkbox" aria-label={l.cells ? l.cells.join(', ') : undefined} checked={on.has(l.point)} onChange={(e) => onTick(e.target.checked ? [...on, l.point!] : [...on].filter((x) => x !== l.point))} />
    : ticks ? <span className={`mk${on.has(l.point) ? ' on' : ''}`}><span className="sr">{on.has(l.point) ? 'You had it' : 'You missed it'}</span></span> : null
  const blocks: Line[][] = []
  for (const l of lines) { const last = blocks.at(-1); if (l.cells && last?.[0].cells) last.push(l); else blocks.push([l]) }
  const bare = !onTick && !ticks
  return <div className="points">{blocks.map((b, i) => b[0].cells ? (
    <div className="scroll" key={i}><table style={{ minWidth: 90 * b[0].cells.length }}><tbody>{b.map((l, n) => <tr key={n} className={l.point === null ? 'th' : undefined}>{!bare && <td className="tick">{mark(l)}</td>}{l.cells!.map((c, k) => l.point === null ? <th key={k}>{c}</th> : <td key={k}>{c}</td>)}</tr>)}</tbody></table></div>
  ) : <Fragment key={i}>{b.map((l) => l.point === null ? <p key="h"><b>{l.text}</b></p> : onTick ? <label key="p" className="pt">{mark(l)}<span>{l.text}</span></label> : <p key="p" className="pt">{mark(l)}<span>{l.text}</span></p>)}</Fragment>)}</div>
}
