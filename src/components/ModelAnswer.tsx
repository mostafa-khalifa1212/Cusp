'use client'
import { Fragment, type ReactNode } from 'react'
import { keyPoints, type Line } from '@/lib/points'

/** A classification map: branches side by side when there is room for them, one under another when there is not. */
export function ClassMap({ lines, mark, covered }: { lines: Line[]; mark?: (l: Line) => ReactNode; covered?: boolean }) {
  const tree = (from: Line[]): ReactNode => {
    const top = Math.min(...from.map((l) => l.depth!)), groups: Line[][] = []
    for (const l of from) if (l.depth! <= top || !groups.length) groups.push([l]); else groups.at(-1)!.push(l)
    return <ul className={groups.length < 5 ? 'few' : undefined}>{groups.map(([l, ...rest], i) => {
      const cut = l.text.indexOf(': '), Tag = mark && l.point !== null ? 'label' : 'div'
      return <li key={i}><Tag className={`node${l.point === null ? ' root' : ''}${covered && l.point !== null ? ' cover' : ''}`}>{l.point !== null && mark?.(l)}<span>{covered && l.point !== null ? <><span className="sr">Covered name </span>{l.text}</> : cut < 0 ? <b>{l.text}</b> : <><b>{l.text.slice(0, cut)}</b> {l.text.slice(cut + 2)}</>}</span></Tag>{rest.length > 0 && tree(rest)}</li>
    })}</ul>
  }
  return <div className="map">{tree(lines)}</div>
}

/** The model answer, one key point on each line. With `onTick` the points can be ticked; with only `ticks` it shows what was ticked. */
export function ModelAnswer({ src, ticks, onTick }: { src: string; ticks?: number[] | null; onTick?: (t: number[]) => void }) {
  const { lines } = keyPoints(src), on = new Set(ticks ?? [])
  const mark = (l: Line) => l.point === null ? null : onTick
    ? <input type="checkbox" aria-label={l.cells ? l.cells.join(', ') : undefined} checked={on.has(l.point)} onChange={(e) => onTick(e.target.checked ? [...on, l.point!] : [...on].filter((x) => x !== l.point))} />
    : ticks ? <span className={`mk${on.has(l.point) ? ' on' : ''}`}><span className="sr">{on.has(l.point) ? 'You had it' : 'You missed it'}</span></span> : null
  const blocks: Line[][] = []
  for (const l of lines) { const last = blocks.at(-1); if ((l.cells && last?.[0].cells) || (l.depth && last?.[0].depth)) last.push(l); else blocks.push([l]) }
  const bare = !onTick && !ticks
  return <div className="points">{blocks.map((b, i) => b[0].depth ? <ClassMap key={i} lines={b} mark={bare ? undefined : mark} /> : b[0].cells ? (
    <div className="scroll" key={i}><table style={{ minWidth: 90 * b[0].cells.length }}><tbody>{b.map((l, n) => <tr key={n} className={l.point === null ? 'th' : undefined}>{!bare && <td className="tick">{mark(l)}</td>}{l.cells!.map((c, k) => l.point === null ? <th key={k}>{c}</th> : <td key={k}>{c}</td>)}</tr>)}</tbody></table></div>
  ) : <Fragment key={i}>{b.map((l) => l.point === null ? <p key="h"><b>{l.text}</b></p> : onTick ? <label key="p" className="pt">{mark(l)}<span>{l.text}</span></label> : <p key="p" className="pt">{mark(l)}<span>{l.text}</span></p>)}</Fragment>)}</div>
}
