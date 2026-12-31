/** Classes are named after the year they graduate. A study year begins on 1 September, as in migration 0006. */
export const YEARS = [1, 2, 3, 4, 5]
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' })
const base = (day: string) => Number(day.slice(0, 4)) - (Number(day.slice(5, 7)) < 9 ? 1 : 0) + 6
/** 1 to 5, or null for someone without a class or already graduated. */
export const studyYear = (classOf?: number | null, day = today()) => { const y = classOf ? base(day) - classOf : 0; return y >= 1 && y <= 5 ? y : null }
export const classIn = (year: number, day = today()) => base(day) - year
/** Subjects without a year are for everyone, and someone without a class sees every subject. */
export const inYear = (subject?: number | null, student?: number | null) => !subject || !student || subject === student
type Someone = { class_of?: number | null; class_checked?: number | null; only_subjects?: string[] | null }
/** The subjects of this person's year, or only the ones they have to pass again. The same rule as in migration 0007. */
export function mySubjects<T extends { id: string; year?: number | null; visible: boolean }>(me: Someone, all: T[]) {
  const year = studyYear(me.class_of), list = all.filter((s) => s.visible && inYear(s.year, year))
  const focus = year && me.class_checked === year ? list.filter((s) => s.year && me.only_subjects?.includes(s.id)) : []
  return focus.length ? list.filter((s) => !s.year || focus.includes(s)) : list
}
