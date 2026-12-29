/**
 * Splits a model answer into the key points a student ticks: every line is one point.
 * A line that ends with ":" is a heading. Lines with | between cells make a table, whose first row is its heading.
 */
export type Line = { text: string; cells?: string[]; point: number | null }

export function keyPoints(src: string): { lines: Line[]; total: number } {
  const raw = src.split('\n').map((s) => s.trim()).filter((s) => s && !/^[|\s:-]+$/.test(s))
  const piped = raw.map((s) => s.includes('|'))
  let total = 0
  const lines = raw.map((s, i): Line => {
    const row = piped[i] && (piped[i - 1] || piped[i + 1])
    if (row) return { text: s, cells: s.replace(/^\||\|$/g, '').split('|').map((c) => c.trim()), point: piped[i - 1] ? total++ : null }
    const text = s.replace(/^(?:[-•*]|\d+[.)])\s+/, '')
    return { text, point: text.endsWith(':') && raw.length > 1 ? null : total++ }
  })
  if (!total && lines.length) { lines.forEach((l) => { l.point = total++ }) }
  return { lines, total: Math.min(total, 60) }
}
