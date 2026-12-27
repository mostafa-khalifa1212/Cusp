import Link from 'next/link'
import { LegalLinks } from '@/components/Legal'
import { TryQuestion } from '@/components/TryQuestion'
import { Bar, Box, Fig, Ink, SheetBg } from '@/components/ui'
import { SITE } from '@/lib/config'
import { getProfile } from '@/lib/supabase/server'

const PROG = [[64, 79, 52], [38, 71, 47], [82, 88, 39], [51, 74, 44], [27, 66, 61]]
// 14 sample weeks, busier towards today
const CAL = Array.from({ length: 98 }, (_, i) => { const x = (i * 37 + (i % 7) * 11) % 10; return i > 85 ? (x > 6 ? 4 : 3) : x < 2 ? 0 : Math.min(3, 1 + Math.floor((x * (i + 30)) / 420)) })
const PARTY = [['Nour', 96, '84%', 9], ['You', 81, '78%', 12], ['Omar', 64, '81%', 3], ['Salma', 40, '90%', 5]]

export default async function Landing() {
  const me = await getProfile().catch(() => null)
  const cta = me ? { href: '/home', text: 'Back to studying' } : { href: '/login', text: 'Start solving' }
  return (
    <>
      <header className="hdr"><div className="wrap top">
        <Link className="logo" href="/">{SITE.name}</Link>
        <nav aria-label="Main"><Link className="btn" href={cta.href}>{me ? 'Open Cusp' : 'Sign in'}</Link></nav>
      </div></header>
      <main>
        <section className="hero sheet"><SheetBg />
          <div>
            <h1 className="enter">Solve it tonight. Know it in the exam.</h1>
            <p className="lede enter b">Question practice for {SITE.audience}. Cusp counts every answer, every second and every day, then shows you what to study next.</p>
            <div className="enter b"><Link className="big" href={cta.href}>{cta.text}</Link></div>
            <p className="hand enter b">Free. Sign in with your {SITE.microsoftReady ? 'faculty' : 'Google'} account</p>
          </div>
          <div className="week drop" role="img" aria-label="Sample study record: a 12 day streak over 14 weeks, 312 solved, 78% correct, 48 seconds each">
            <span className="tape" />
            <div className="streak"><span className="circ"><b>12</b></span><span className="hand">days in a row,<br />don’t stop now</span></div>
            <div className="cal">{CAL.map((l, i) => <i key={i} className={l ? `l${l}` : ''} />)}</div>
            <div className="foot"><span><b>312</b>solved</span><span><b>78%</b>correct</span><span><b>48 s</b>each</span></div>
          </div>
        </section>

        <section className="wrap sect">
          <h2>Nothing you solve gets lost</h2>
          <div className="figures"><Fig n="312" label="questions solved" /><Fig n="78%" label="answered correctly" /><Fig n="48 s" label="average per question" /><Fig n="12" label="day streak" /></div>
          <Box>{SITE.subjects.map((s, i) => (
            <div className="subj" key={s}><h3>{s}</h3><Bar value={PROG[i][0]} label={`${PROG[i][0]}% done`} /><span><b>{PROG[i][0]}%</b> done</span><span><b>{PROG[i][1]}%</b> right</span><span><b>{PROG[i][2]} s</b> each</span></div>
          ))}</Box>
          <p className="soft small" style={{ marginTop: 14 }}>Sample numbers. Yours start at zero.</p>
        </section>

        <section className="rip"><div className="wrap split">
          <div><h2 style={{ fontSize: 'clamp(38px, 5vw, 64px)' }}>Compare your week with friends. Only if you want to.</h2><p>Start a party and send the code to your friends. Other students see your numbers only inside a party you join. The people who run Cusp can see everyone’s.</p></div>
          <div className="box" style={{ color: 'var(--ink)' }}><Ink />
            <h3 style={{ marginBottom: 10 }}>Night owls, this week</h3>
            <table><thead><tr><th>Name</th><th className="n">Solved</th><th className="n">Correct</th><th className="n">Streak</th></tr></thead>
              <tbody>{PARTY.map(([n, s, c, d]) => <tr key={n}><td><b>{n}</b></td><td className="n">{s}</td><td className="n">{c}</td><td className="n">{d}</td></tr>)}</tbody></table>
            <p className="soft small" style={{ marginTop: 10 }}>A sample party.</p>
          </div>
        </div></section>

        <section className="wrap sect split">
          <div><h2>Wrong answers explain themselves</h2><p>In study mode the reason appears the moment you commit. In exam mode the clock runs and everything stays sealed until you hand it in.</p><p className="hand" style={{ marginTop: 22 }}>Go on, get this one wrong.</p></div>
          <TryQuestion />
        </section>
      </main>
      <footer className="footer"><div className="wrap row"><b>{SITE.name}</b><span className="soft">Made by a student. Not an official {SITE.university} University site.</span><span className="row push"><LegalLinks /></span></div></footer>
    </>
  )
}
