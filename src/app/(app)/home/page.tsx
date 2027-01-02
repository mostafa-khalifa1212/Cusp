import type { Metadata } from 'next'
import Link from 'next/link'
import { NoParty, PartyRank, type Ranked } from '@/components/PartyRank'
import { type Party, PartyList } from '@/components/PartyList'
import { Exams } from '@/components/Exams'
import { WeekBoard } from '@/components/WeekBoard'
import { YearCheck } from '@/components/YearCheck'
import { studyYear } from '@/lib/year'
import { HomeTour } from '@/components/Tour'
import { QuickStart } from '@/components/QuickStart'
import { WeakList } from '@/components/WeakList'
import { ShareCard } from '@/components/ShareCard'
import { Count } from '@/components/Count'
import { Bar, Box, Fig, SheetBg } from '@/components/ui'
import type { Board } from '@/lib/types'
import { addDays, dayName, hours, pct, plural, secs, share } from '@/lib/format'
import { call, getClasses, getEvents, getStats, requireProfile, tryCall } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Home' }
export default async function Home({ searchParams }: { searchParams: Promise<{ tour?: string }> }) {
  const [me, s, parties, events, { tour }, board] = await Promise.all([requireProfile(), getStats(), tryCall<Ranked[]>('my_party_ranks').then(async (ranks) => ({ ranks, old: ranks ? [] : await call<Party[]>('my_parties') })), getEvents(), searchParams, tryCall<Board>('week_board').catch(() => null)]) // Home works without the board
  const soon = (events ?? []).filter((e) => e.kind !== 'exam' && e.day >= s.today && e.day <= addDays(s.today, 14) && (!e.subject_id || s.subjects.some((x) => x.id === e.subject_id)))
  const by = new Map(s.days.map((d) => [d.day, d.n]))
  const week = Array.from({ length: 7 }, (_, i) => addDays(s.today, i - 6))
  const left = Math.max(0, s.goal - s.solved_today)
  const open = s.sessions.find((x) => !x.finished_at)
  const year = studyYear(me.class_of), moved = me.class_of && me.class_checked && year !== me.class_checked
  return (
    <div className="stack lg">
      {moved && <YearCheck id={me.id} classOf={me.class_of!} was={me.class_checked!} year={year} subjects={(await getClasses()).find((c) => c.year === me.class_checked)?.subjects ?? []} canPick={me.only_subjects !== undefined} />}
      <HomeTour user={me.id} name={me.full_name.split(' ')[0]} goal={s.goal} fresh={!s.solved && !s.sessions.length} again={tour === '1'} empty={!s.subjects.some((x) => x.total)} />
      <section className="sheet today"><SheetBg live="calm" />
        <div className="stack">
          <h1>Hello, {me.full_name.split(' ')[0]}</h1>
          <p>{left ? `${plural(left, 'more question')} today ${s.streak ? 'keeps your streak alive' : 'starts a new streak'}.` : 'Today is counted. Anything more is a bonus.'}</p>
          <Bar value={share(s.solved_today, s.goal)} label={`${s.solved_today} of ${s.goal} solved today`} />
          <p className="small">{s.solved_today} of {s.goal} solved today</p>
          <div className="row" style={{ marginTop: 8 }}>{open ? <Link className="big" href={`/session/${open.id}`}>Carry on, {open.answered} of {open.total}</Link> : <Link className="big" href="/practice">Start solving</Link>}{Boolean(s.due) && <QuickStart filter="due" count={Math.min(20, s.due!)}>Review {plural(Math.min(20, s.due!), 'old mistake')}</QuickStart>}</div>
        </div>
        <div className="stack">
          <div className="row"><span className="n">{s.streak ? <Count value={s.streak} /> : 0}</span><span className="best">{s.streak === 1 ? 'day in a row' : 'days in a row'}<br />best ever: {s.best_streak}</span></div>
          <div className="days">{week.map((d) => <div key={d}><i className={(by.get(d) ?? 0) >= s.goal ? 'on' : ''} title={dayName(d)}>{by.get(d) ?? 0}</i>{dayName(d, { weekday: 'short' })}</div>)}</div>
          {s.streak > 1 && <div><ShareCard card={{ kind: 'streak', days: s.streak, best: s.best_streak, week: week.map((d) => ({ day: dayName(d, { weekday: 'short' }), n: by.get(d) ?? 0, on: (by.get(d) ?? 0) >= s.goal })) }}>Share my streak</ShareCard></div>}
        </div>
      </section>

      <Exams s={s} events={events} />

      <div className={board ? 'duo' : ''}>
        {board && <WeekBoard b={board} />}
        <section className="stack" id="parties">
          <div className="row"><h2>Your party</h2><Link className="link push" href="/parties">All parties</Link></div>
          {parties.ranks?.length ? <PartyRank list={parties.ranks} /> : parties.old.length ? <PartyList list={parties.old} /> : <NoParty />}
        </section>
      </div>

      {soon.length > 0 && <section className="stack"><h2>Coming up</h2><Box className="qlist">{soon.map((e) => { const x = s.subjects.find((o) => o.id === e.subject_id); return <div className="event" key={e.id}><b>{dayName(e.day, { weekday: 'short', day: 'numeric', month: 'short' })}</b><span>{e.title}</span>{x && <Link className="soft" href={`/subjects/${x.id}`}>{x.name}</Link>}</div> })}</Box></section>}

      <div className="figures" style={{ margin: '14px 0' }}>
        <Fig n={s.solved.toLocaleString('en')} label="questions solved" note={`${s.solved_week} this week`} />
        <Fig n={pct(s.correct, s.graded)} label="answered correctly" note={`${pct(s.correct_week, s.graded_week)} this week`} />
        <Fig n={secs(s.avg_ms)} label="average per question" note={`${secs(s.avg_ms_week)} this week`} />
        <Fig n={hours(s.total_ms)} label="time spent solving" />
      </div>

      <section className="stack">
        <h2>Your subjects</h2>
        {!s.subjects.length && <Box><p>There are no subjects for your year yet. They will show up here when they are added. If this is not your year, change your class on the <Link className="link" href="/account">Account page</Link>.</p></Box>}
        {s.subjects.length > 0 && <Box>{s.subjects.map((x) => (
          <div className="subj" key={x.id}><h3><Link href={`/subjects/${x.id}`}>{x.name}</Link></h3><Bar value={share(x.done, x.total)} label={`${x.done} of ${x.total} questions done`} />{x.total ? <span><b>{x.done}</b>/{x.total} done</span> : <span className="soft">No questions yet</span>}<span><b>{pct(x.correct, x.graded)}</b> right</span><span><b>{secs(x.avg_ms)}</b> each</span></div>
        ))}</Box>}
      </section>

      <WeakList topics={s.topics} title="Worth another look" limit={4} below={0.7} own />
    </div>
  )
}
