/** Topic names start with their lecture, as in "Lec. 4 Anticholinergics: Atropine" or "Lec. 9-10 Immunity: Tumors". */
export type Named = { id: string; name: string }
export type Lecture<T extends Named> = { key: string; label: string; titles: string[]; topics: T[] }

export function readName(name: string) {
  const m = name.trim().match(/^lec(?:ture)?s?\b\.?\s*(\d+)(?:\s*(?:-|–|&|and)\s*(\d+))?\s*[:.\-–]?\s*(.*)$/i)
  const rest = m ? m[3] : name.trim(), at = m ? rest.indexOf(':') : -1
  const title = at > 0 ? rest.slice(0, at).trim() : m ? rest : ''
  return { n: m ? Number(m[1]) : null, key: m ? m[1] + (m[2] ? `-${m[2]}` : '') : '', title, sub: (at > 0 ? rest.slice(at + 1).trim() : rest) || name.trim() }
}
/** One entry per lecture, in lecture order. Topics without a lecture number come last, under the key ''. */
export function byLecture<T extends Named>(topics: T[]): Lecture<T>[] {
  const all = new Map<string, Lecture<T> & { n: number }>()
  for (const t of topics) {
    const r = readName(t.name)
    let l = all.get(r.key)
    if (!l) all.set(r.key, (l = { key: r.key, n: r.n ?? Infinity, label: r.key ? `Lecture ${r.key}` : 'Other topics', titles: [], topics: [] }))
    if (r.title && !l.titles.includes(r.title)) l.titles.push(r.title)
    l.topics.push(t)
  }
  return [...all.values()].sort((a, b) => (a.n === b.n ? a.key.localeCompare(b.key, 'en', { numeric: true }) : a.n - b.n))
}
/** The same topics under their headings: "Anticholinergics" with Atropine, Ganglion blockers and so on. */
export function byTitle<T extends Named>(l: Lecture<T>) {
  const all = new Map<string, T[]>()
  for (const t of l.topics) { const k = readName(t.name).title; all.set(k, [...(all.get(k) ?? []), t]) }
  return [...all].map(([title, topics]) => ({ title, topics }))
}
