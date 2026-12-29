/** Topic names start with their lecture, as in "Lec. 4 Anticholinergics: Atropine" or "Lec. 9-10 Immunity: Tumors". Practical sections work the same way: "Sec. 2 Bonds". */
export type Named = { id: string; name: string }
export type Lecture<T extends Named> = { key: string; label: string; titles: string[]; topics: T[] }

export function readName(name: string) {
  const m = name.trim().match(/^(lec(?:ture)?s?|sec(?:tion)?s?)\b\.?\s*(\d+)(?:\s*(?:-|–|&|and)\s*(\d+))?\s*[:.\-–]?\s*(.*)$/i)
  const rest = m ? m[4] : name.trim(), at = m ? rest.indexOf(':') : -1
  const sec = /^s/i.test(m?.[1] ?? ''), num = m ? m[2] + (m[3] ? `-${m[3]}` : '') : ''
  const title = at > 0 ? rest.slice(0, at).trim() : m ? rest : ''
  return { n: m ? Number(m[2]) : null, key: m ? (sec ? 's' : '') + num : '', label: m ? `${sec ? 'Section' : 'Lecture'} ${num}` : '', title, sub: (at > 0 ? rest.slice(at + 1).trim() : rest) || name.trim() }
}
const rank = (key: string) => (!key ? 2 : key[0] === 's' ? 1 : 0)
/** One entry per lecture, in lecture order, then one per section. Topics without a lecture number come last, under the key ''. */
export function byLecture<T extends Named>(topics: T[]): Lecture<T>[] {
  const all = new Map<string, Lecture<T> & { n: number }>()
  for (const t of topics) {
    const r = readName(t.name)
    let l = all.get(r.key)
    if (!l) all.set(r.key, (l = { key: r.key, n: r.n ?? Infinity, label: r.label || 'Other topics', titles: [], topics: [] }))
    if (r.title && !l.titles.includes(r.title)) l.titles.push(r.title)
    l.topics.push(t)
  }
  return [...all.values()].sort((a, b) => rank(a.key) - rank(b.key) || (a.n === b.n ? a.key.localeCompare(b.key, 'en', { numeric: true }) : a.n - b.n))
}
/** The same topics under their headings: "Anticholinergics" with Atropine, Ganglion blockers and so on. */
export function byTitle<T extends Named>(l: Lecture<T>) {
  const all = new Map<string, T[]>()
  for (const t of l.topics) { const k = readName(t.name).title; all.set(k, [...(all.get(k) ?? []), t]) }
  return [...all].map(([title, topics]) => ({ title, topics }))
}
