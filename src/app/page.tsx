import { Cta } from '@/components/Cta'
import { LegalLinks } from '@/components/Legal'
import { HeroCard } from '@/components/HeroCard'
import { Logo } from '@/components/Logo'
import { SoundButton } from '@/components/SoundButton'
import { TryQuestion } from '@/components/TryQuestion'
import { Showcase } from '@/components/Showcase'
import { Bar, Box, SheetBg } from '@/components/ui'
import { SITE } from '@/lib/config'

const PROG = [[64, 79, 52], [38, 71, 47], [82, 88, 39], [51, 74, 44], [27, 66, 61]]
// 14 sample weeks, busier towards today
const CAL = Array.from({ length: 98 }, (_, i) => { const x = (i * 37 + (i % 7) * 11) % 10; return i > 85 ? (x > 6 ? 4 : 3) : x < 2 ? 0 : Math.min(3, 1 + Math.floor((x * (i + 30)) / 420)) })
const PARTY = [['Nour', 96, '84%', 9], ['You', 81, '78%', 12], ['Omar', 64, '81%', 3], ['Salma', 40, '90%', 5]]

export default function Landing() {
  return (
    <>
      <header className="hdr"><div className="wrap top">
        <Logo />
        <nav aria-label="Main"><Cta className="btn" text="Sign in" back="Open Cusp" /><SoundButton /></nav>
      </div></header>
      <main>
        <section className="hero sheet"><SheetBg live />
          <div className="enter">
            <h1>Every question is higher ground.</h1>
            <p className="lede">Question practice for {SITE.audience}. Cusp counts every answer, every second and every day, then shows you what to study next.</p>
            <Cta className="big" text="Start solving" back="Back to studying" />
          </div>
          <HeroCard />
        </section>

        <Showcase />

        <section className="wrap sect">
          <div className="split">
            <div><h2>Nothing you solve gets lost</h2><p>Ten questions make a day count. Miss one and the streak starts over, but every answer stays in your numbers.</p></div>
            <div className="box week" role="img" aria-label="Sample study record: a 12 day streak over 14 weeks, 312 solved, 78% correct, 48 seconds each">
              <div className="streak"><b>12</b><span>days in a row,<br />don’t stop now</span></div>
              <div className="cal">{CAL.map((l, i) => <i key={i} className={l ? `l${l}` : ''} />)}</div>
              <div className="foot"><span><b>312</b>solved</span><span><b>78%</b>correct</span><span><b>48 s</b>each</span></div>
            </div>
          </div>
          <Box>{SITE.subjects.map((s, i) => (
            <div className="subj" key={s}><h3>{s}</h3><Bar value={PROG[i][0]} label={`${PROG[i][0]}% done`} /><span><b>{PROG[i][0]}%</b> done</span><span><b>{PROG[i][1]}%</b> right</span><span><b>{PROG[i][2]} s</b> each</span></div>
          ))}</Box>
          <p className="soft small" style={{ marginTop: 28 }}>Sample numbers. Yours start at zero.</p>
        </section>

        <section className="rip"><div className="wrap split">
          <div><h2>Compare your week with friends. Only if you want to.</h2><p>Start a party and send the link to your friends. Other students see your numbers only inside a party you join. The people who run Cusp can see everyone’s.</p></div>
          <div className="box card">
            <h3 style={{ marginBottom: 10 }}>Night owls, this week</h3>
            <table><thead><tr><th>Name</th><th className="n">Solved</th><th className="n">Correct</th><th className="n">Streak</th></tr></thead>
              <tbody>{PARTY.map(([n, s, c, d]) => <tr key={n}><td><b>{n}</b></td><td className="n">{s}</td><td className="n">{c}</td><td className="n">{d}</td></tr>)}</tbody></table>
            <p className="soft small" style={{ marginTop: 10 }}>A sample party.</p>
          </div>
        </div></section>

        <section className="wrap sect split">
          <div><h2>Wrong answers explain themselves</h2><p>In study mode the reason appears the moment you commit. In exam mode the clock runs and everything stays sealed until you hand it in.</p><p style={{ marginTop: 18 }}><b>Go on, get this one wrong.</b></p></div>
          <TryQuestion />
        </section>
      </main>
      <footer className="footer"><div className="wrap row"><Logo /><span className="soft">Made by a student. Not an official {SITE.university} University site.</span><span className="row push"><LegalLinks /></span></div></footer>
    </>
  )
}
