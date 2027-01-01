import type { Stats } from './types'

export type Badge = { id: string; name: string; how: string; have: number; need: number; won?: boolean; fresh?: boolean; secret?: boolean }
/** Every badge, with how far this person is. Used only until migration 0008 has run; after that the database keeps them (my_badges), with the secret ones. The artwork is public/badges/<id>.svg. */
export function badges(s: Stats): Badge[] {
  const streak = (n: number) => ({ id: `streak-${n}`, name: `${n} days`, how: `Reach a ${n} day streak`, have: s.best_streak, need: n })
  const solved = (n: number) => ({ id: `solved-${n}`, name: `${n} solved`, how: `Solve ${n} questions`, have: s.solved, need: n })
  const sharp = s.days.some((d) => d.graded >= 20 && d.correct / d.graded >= 0.9)
  const best = s.subjects.filter((x) => x.total > 0).sort((a, b) => b.done / b.total - a.done / a.total)[0]
  return [
    { id: 'first', name: 'First question', how: 'Solve your first question', have: s.solved, need: 1 },
    ...[3, 7, 12, 30, 100].map(streak), ...[100, 500, 1000].map(solved),
    { id: 'big-day', name: 'Big day', how: 'Solve 50 questions in one day', have: Math.max(0, ...s.days.map((d) => d.n)), need: 50 },
    { id: 'sharp', name: 'Sharp day', how: 'Get 90% right on a day with 20 or more', have: Number(sharp), need: 1 },
    { id: 'summit', name: 'Summit', how: 'Solve every question in a subject', have: best?.done ?? 0, need: best?.total ?? 1 },
  ]
}
