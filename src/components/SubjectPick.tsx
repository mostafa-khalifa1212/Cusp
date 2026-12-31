'use client'
export type Named = { id: string; name: string }
/** Which subjects someone has to pass again. */
export function SubjectPick({ subjects, picked, set }: { subjects: Named[]; picked: string[]; set: (p: string[]) => void }) {
  return <fieldset><legend>Which subjects do you have to pass?</legend><div className="chips">{subjects.map((s) => <label className="chip" key={s.id}><input type="checkbox" checked={picked.includes(s.id)} onChange={(e) => set(e.target.checked ? [...picked, s.id] : picked.filter((x) => x !== s.id))} />{s.name}</label>)}</div></fieldset>
}
/** What to save: null means the whole year. */
export const onlyThese = (subjects: Named[], picked: string[]) => { const p = picked.filter((x) => subjects.some((s) => s.id === x)); return p.length && p.length < subjects.length ? p : null }
