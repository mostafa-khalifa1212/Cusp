import type { Subject } from '@/lib/types'
import { YEARS } from '@/lib/year'

/** The options of a subject menu, under their year once subjects have one. */
export function SubjectOptions({ subjects }: { subjects: Subject[] }) {
  const list = (all: Subject[]) => all.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)
  if (!subjects.some((s) => s.year)) return <>{list(subjects)}</>
  return <>{[...YEARS, null].map((y) => { const mine = subjects.filter((s) => (s.year ?? null) === y); return mine.length > 0 && <optgroup key={String(y)} label={y ? `Year ${y}` : 'Every year'}>{list(mine)}</optgroup> })}</>
}
