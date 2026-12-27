import Link from 'next/link'
import { Bar, Box, Fig } from './ui'
import { addDays, dayName, hours, pct, plural, secs, share, stamp } from '@/lib/format'
import type { Stats } from '@/lib/types'

export function Cols({ data, max, short }: { data: { day: string; v: number; t: string }[]; max: number; short?: boolean }) {
  return <><div className="cols">{data.map((d) => <div key={d.day} title={`${dayName(d.day)}: ${d.t}`}><span>{d.t}</span><i style={{ height: `${(82 * d.v) / max}%` }} /></div>)}</div><div className="colx" aria-hidden="true">{data.map((d) => <span key={d.day}>{dayName(d.day, short ? { day: 'numeric' } : undefined)}</span>)}</div></>
}
/** Everything we know about one person's practice. `own` is off when an admin looks at someone else. */
export function StatsView({ s, own = true }: { s: Stats; own?: boolean }) {
  const by = new Map(s.days.map((d) => [d.day, d]))
  const wd = new Date(`${s.today}T00:00:00Z`).getUTCDay(), offset = (wd + 1) % 7 // weeks start on Saturday
  const first = addDays(s.today, -offset - 25 * 7)
  const cells = Array.from({ length: 182 }, (_, i) => addDays(first, i))
  const recent = s.days.filter((d) => d.graded).slice(-8)
  const level = (n: number) => (!n ? '' : n >= s.goal * 3 ? 'l4' : n >= s.goal ? 'l3' : n >= s.goal / 2 ? 'l2' : 'l1')
  return (
    <div className="stack lg">
      <div className="figures">
        <Fig n={s.solved.toLocaleString('en')} label="questions solved" note={`${s.solved_week} this week`} /><Fig n={pct(s.correct, s.graded)} label="answered correctly" note={`${s.correct} of ${s.graded}`} />
        <Fig n={secs(s.avg_ms)} label="average per question" note={`${secs(s.avg_ms_week)} this week`} /><Fig n={s.streak} label="day streak" note={`best ever: ${s.best_streak}`} /><Fig n={hours(s.total_ms)} label="time spent solving" />
      </div>
      <Box className="stack"><h2>The last six months</h2>
        <div className="scroll"><div className="cal" style={{ minWidth: 400 }} role="img" aria-label={`${plural(s.days.length, 'active day')} in the last six months`}>{cells.map((d) => <i key={d} className={d > s.today ? 'none' : level(by.get(d)?.n ?? 0)} title={d > s.today ? undefined : `${dayName(d)}: ${by.get(d)?.n ?? 0} solved`} />)}</div></div>
        <p className="soft small">Full blue is a day that counts for the streak, {s.goal} questions or more. Gold is {s.goal * 3} or more.</p></Box>
      {recent.length > 0 ? <div className="grid2">
        <Box className="stack"><h2>Correct, by day</h2><Cols max={100} data={recent.map((d) => ({ day: d.day, v: share(d.correct, d.graded), t: pct(d.correct, d.graded) }))} /></Box>
        <Box className="stack"><h2>Seconds per question</h2><Cols max={Math.max(1, ...recent.map((d) => d.avg_ms ?? 0))} data={recent.map((d) => ({ day: d.day, v: d.avg_ms ?? 0, t: String(Math.round((d.avg_ms ?? 0) / 1000)) }))} /></Box>
      </div> : <Box>{own ? <p>Solve a few questions and your charts appear here. <Link className="link" href="/practice">Start solving</Link></p> : <p>No answers yet.</p>}</Box>}
      <section className="stack"><h2>By subject</h2><Box>{s.subjects.map((x) => <div className="subj" key={x.id}><h3>{x.name}</h3><Bar value={share(x.done, x.total)} label={`${x.done} of ${x.total} questions done`} /><span><b>{x.done}</b>/{x.total} done</span><span><b>{pct(x.correct, x.graded)}</b> right</span><span><b>{secs(x.avg_ms)}</b> each</span></div>)}</Box></section>
      {s.topics.length > 0 && <section className="stack"><h2>By topic, weakest first</h2><Box><table><thead><tr><th>Topic</th><th className="n">Correct</th><th className="n">Answered</th></tr></thead><tbody>{s.topics.slice(0, 12).map((t) => <tr key={t.id}><td><b>{t.name}</b><br /><span className="soft small">{t.subject}</span></td><td className="n">{pct(t.correct, t.graded)}</td><td className="n">{t.graded}</td></tr>)}</tbody></table></Box></section>}
      {s.sessions.length > 0 && <section className="stack"><h2>Recent sessions</h2><Box><table><thead><tr><th>Session</th><th className="n">Answered</th><th className="n">Correct</th></tr></thead><tbody>{s.sessions.map((x) => <tr key={x.id}><td>{own ? <Link href={`/session/${x.id}`}><b>{x.subject ?? 'All mixed'}</b></Link> : <b>{x.subject ?? 'All mixed'}</b>}<br /><span className="soft small">{x.mode === 'exam' ? 'Exam' : 'Study'}, {stamp(x.started_at)}{x.finished_at ? '' : ', still open'}</span></td><td className="n">{x.answered}/{x.total}</td><td className="n">{x.finished_at || x.mode === 'study' ? x.mcqs ? `${x.correct}/${x.mcqs}` : '–' : 'sealed'}</td></tr>)}</tbody></table></Box></section>}
    </div>
  )
}
