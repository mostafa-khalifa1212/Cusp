import Link from 'next/link'
import { dayName, nth, pct, plural } from '@/lib/format'
import type { Board } from '@/lib/types'
import { ShareCard } from './ShareCard'
import { Box } from './ui'

const who = (x: { name: string | null; me: boolean }) => (x.me ? (x.name ? `${x.name} (you)` : 'You, name hidden') : x.name ?? 'A student')
/** The best three since Saturday, and how far this person is from the next place. */
export function WeekBoard({ b }: { b: Board }) {
  const days = b.ends ? Math.round((Date.parse(b.ends) - Date.parse(b.today)) / 864e5) : 0
  const need = b.me && b.above != null ? b.above - b.me.correct + 1 : 0
  return <section className="stack" id="board">
    <div className="row"><h2>This week’s top 3</h2>{b.ends && <span className="soft push">{days === 1 ? 'Ends tonight' : `${days} days left`}</span>}</div>
    <Box className="stack">
      {b.starts ? <p><b>The first week starts on {dayName(b.starts, { weekday: 'long', day: 'numeric', month: 'long' })}.</b> Whoever gets the most questions right in a week is on top, and every Saturday it starts again.</p>
        : b.top.length ? <ol className="podium">{b.top.map((x) => <li key={x.place} className={`p${x.place}${x.me ? ' me' : ''}`}><i aria-label={nth(x.place)}>{x.place}</i>{x.place === 1 && <span className="sparks" aria-hidden="true"><s /><s /><s /><s /></span>}<b>{who(x)}</b><span><b>{x.correct.toLocaleString('en')}</b> correct</span><span className="soft">{pct(x.correct, x.answered)} right</span></li>)}</ol>
          : <p>Nobody is on the board yet this week. One correct answer puts you first.</p>}
      {!b.starts && (b.role !== 'student' ? <p className="soft small">Admins are not ranked, because they can see the answers.</p>
        : b.me ? <div className="row"><p>{b.me.place === 1 ? <><b>You are first</b> of {plural(b.people, 'student')}. Keep going.</> : <><b>You are {nth(b.me.place)}</b> of {plural(b.people, 'student')}, with {plural(b.me.correct, 'correct answer')}. {need} more to pass {nth(b.me.place - 1)}.</>}</p>
          {b.me.place <= 3 && <ShareCard className="btn sm push" card={{ kind: 'place', place: b.me.place as 1 | 2 | 3, correct: b.me.correct, percent: pct(b.me.correct, b.me.answered) }}>Share my place</ShareCard>}</div>
          : <p>You are not on the board yet. <Link className="link" href="/practice">Get one question right</Link> to join.</p>)}
      {b.last.length > 0 && <p className="small"><b>Last week:</b> {b.last.map((x) => `${nth(x.place)} ${who(x)}, ${x.correct}`).join('. ')}.</p>}
      <p className="soft small">Multiple choice only. Each question counts once a week, by your first answer. {b.as ? <>You show up as <b>{b.as}</b>. <Link href="/account#board-name">Change it</Link></> : <>You can hide your name on the <Link href="/account">Account page</Link>.</>}</p>
    </Box>
  </section>
}
