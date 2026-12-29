/**
 * Splits a model answer into the key points a student ticks: every line is one point.
 * A line that ends with ":" is a heading. Lines with | between cells make a table, whose first row is its heading.
 * Lines that start with > make a map: > is its title, >> a branch under it, >>> a branch under that.
 */
export type Line = { text: string; cells?: string[]; depth?: number; point: number | null }

/** A line of a map. One with only "> 5 mg" in it is ordinary text, so a map needs a >> somewhere. */
const MAP = /^(>{1,5})\s+(.+)$/, isMap = (lines: string[]) => lines.some((s) => /^>>+\s/.test(s.trim()))

export function keyPoints(src: string): { lines: Line[]; total: number } {
  const raw = src.split('\n').map((s) => s.trim()).filter((s) => s && !/^[|\s:-]+$/.test(s))
  const piped = raw.map((s) => s.includes('|'))
  const mapped = isMap(raw)
  let total = 0
  const lines = raw.map((s, i): Line => {
    const row = piped[i] && (piped[i - 1] || piped[i + 1])
    if (row) return { text: s, cells: s.replace(/^\||\|$/g, '').split('|').map((c) => c.trim()), point: piped[i - 1] ? total++ : null }
    const at = mapped && s.match(MAP)
    if (at) return { text: at[2], depth: at[1].length, point: at[1].length > 1 ? total++ : null }
    const text = s.replace(/^(?:[-•*]|\d+[.)])\s+/, '')
    return { text, point: text.endsWith(':') && raw.length > 1 ? null : total++ }
  })
  if (!total && lines.length) { lines.forEach((l) => { l.point = total++ }) }
  return { lines, total: Math.min(total, 60) }
}

/** A question and, under it, the map with its names covered. */
export const splitStem = (stem: string) => {
  const lines = stem.split('\n'), n = isMap(lines) ? lines.findIndex((s) => MAP.test(s.trim())) : -1
  return n < 0 ? { text: stem, map: '' } : { text: lines.slice(0, n).join('\n').trim(), map: lines.slice(n).join('\n') }
}
/** The saved question carries the map of its answer with numbers in place of the names, so nothing gives them away early. */
export const withMap = (type: string, stem: string, answer: string) => {
  const { text } = splitStem(stem), map = type === 'mcq' ? [] : keyPoints(answer).lines.filter((l) => l.depth)
  let n = 0
  return map.length ? `${text}\n\n${map.map((l) => `${'>'.repeat(l.depth!)} ${l.point === null ? l.text : ++n}`).join('\n')}` : text
}
