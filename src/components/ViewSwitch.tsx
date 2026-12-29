'use client'
import { useView } from '@/lib/useView'

/** By lecture or by topic, for every list on the site at once. */
export function ViewSwitch() {
  const [view, set] = useView()
  return <div className="switch" role="group" aria-label="Show">{([['lecture', 'By lecture'], ['topic', 'By topic']] as const).map(([v, t]) => <button type="button" key={v} aria-pressed={view === v} onClick={() => set(v)}>{t}</button>)}</div>
}
