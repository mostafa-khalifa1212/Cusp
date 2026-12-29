import { byLecture, readName } from '@/lib/lectures'
import type { Topic } from '@/lib/types'

/** The options of a topic menu, grouped by lecture. `whole` adds one that means the whole lecture. */
export const TopicOptions = ({ topics, whole }: { topics: Topic[]; whole?: boolean }) => <>{byLecture(topics).map((l) => <optgroup key={l.key} label={[l.label, l.titles.join(', ')].filter(Boolean).join(': ')}>
  {whole && l.key && l.topics.length > 1 && <option value={l.topics.map((t) => t.id).join()}>All of {l.label.toLowerCase()}</option>}
  {l.topics.map((t) => { const r = readName(t.name); return <option key={t.id} value={t.id}>{r.title && l.titles.length > 1 ? `${r.title}: ${r.sub}` : r.sub}</option> })}
</optgroup>)}</>
