'use client'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { QuickStart } from './QuickStart'

/** `at` is the part of the page to light up. A step whose part is not on this page is left out; without `at` the card stands in the middle. */
type Step = { at?: string; title: string; body: string }
const nav = (page: string) => `.hdr nav a[href="${page}"]`
const HOME = (name: string, goal: number, empty: boolean): Step[] => [
  { title: `Welcome to Cusp, ${name}`, body: 'Here is where everything is. It takes less than a minute.' },
  { at: '.today', title: 'Your day starts here', body: `Solve ${goal} questions in a day and the day counts. Days in a row make your streak.` },
  { at: '.exams', title: 'Your exams', body: 'How many days are left, and how many questions you still have in each subject.' },
  { at: nav('/practice'), title: 'Practice', body: 'Choose a subject, the lectures and how many questions. Study explains every answer as you go. Exam runs against the clock.' },
  { at: nav('/progress'), title: 'Progress', body: 'Your accuracy, your speed and your weakest topics, so you know what to solve next.' },
  { at: nav('/parties'), title: 'Study parties', body: 'Start one and send your friends the link. You see each other’s week and can write to each other.' },
  { at: '.hdr .tools', title: 'Badges, news and sound', body: 'You win badges as you solve, some of them secret, and you can stick them on your screen. The bell has your news, and the speaker turns sounds on.' },
  { at: nav('/account'), title: 'Account', body: 'Put Cusp on your home screen, turn on reminders, change your class, or see this tour again.' },
  { title: 'That’s everything', body: empty ? 'Questions for your year are on their way. They show up here as soon as they are added.' : 'The best way to start is to solve. Try ten questions from all your subjects.' },
]
const SOLVE: Step[] = [
  { at: '.runner .opts, .runner textarea', title: 'Answer here', body: 'Choose an option, or write your answer if there are none. The small button beside an option crosses it out.' },
  { at: '.runner .btn.hot', title: 'Then check it', body: 'You see the right answer, why yours was wrong and a short explanation. Written answers show a model answer, and you mark your own.' },
  { at: '.runner > .row', title: 'Flag or report', body: 'Flag a question to find it again under Practice. If something looks wrong, report it and we fix it.' },
]
const key = (kind: string, user: string) => `cusp-tour-${kind}-${user}`
const get = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const set = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private window: it may show again */ } }

/** A new account sees this once on Home. `again` shows it whatever happened before. */
export const HomeTour = ({ user, name, goal, fresh, again, empty }: { empty: boolean; user: string; name: string; goal: number; fresh: boolean; again: boolean }) =>
  <Tour key={String(again)} steps={HOME(name, goal, empty)} start={() => again || (fresh && !get(key('home', user)))} last={!empty}
    // whoever took the tour also gets the short one on their first question
    onEnd={(all) => { set(key('home', user), 'seen'); if (all) set(key('solve', user), 'next'); if (again) history.replaceState(null, '', '/home') }} />
export const SolveTour = ({ user }: { user: string }) => <Tour steps={SOLVE} start={() => get(key('solve', user)) === 'next'} onEnd={() => set(key('solve', user), 'seen')} />

function Tour({ steps, start, onEnd, last }: { steps: Step[]; start: () => boolean; onEnd: (all: boolean) => void; last?: boolean }) {
  const box = useRef<HTMLDialogElement>(null), card = useRef<HTMLDivElement>(null), next = useRef<HTMLButtonElement>(null)
  const [list, setList] = useState<Step[]>([])
  const [i, setI] = useState(0)
  const [spot, setSpot] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null)
  const begin = useRef(start), s = list[i], end = i === list.length - 1

  useEffect(() => { if (begin.current()) setList(steps.filter((x) => !x.at || document.querySelector(x.at)?.getClientRects().length)) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const measure = useCallback(() => {
    const el = s?.at ? document.querySelector(s.at) : null, c = card.current
    if (!c) return
    const W = document.documentElement.clientWidth, H = innerHeight, cw = c.offsetWidth, ch = c.offsetHeight
    if (!el) { setSpot(null); setPlace({ left: (W - cw) / 2, top: Math.max(12, (H - ch) / 2) }); return }
    const r = el.getBoundingClientRect(), pad = 8
    const x = Math.max(4, r.left - pad), y = Math.max(4, r.top - pad), w = Math.min(W - 4, r.right + pad) - x, h = Math.min(H - 4, r.bottom + pad) - y
    const below = y + h + 16, above = y - ch - 16, top = below + ch <= H - 12 ? below : above >= 12 ? above : H - ch - 18
    setSpot({ x, y, w, h: top > y ? Math.min(h, top - 14 - y) : h })
    setPlace({ left: Math.min(Math.max(12, x + w / 2 - cw / 2), W - cw - 12), top })
  }, [s])
  useLayoutEffect(() => {
    if (!s) return
    if (!box.current?.open) box.current?.showModal() // before measuring: a closed dialog has no size
    const el = s.at ? document.querySelector(s.at) : null
    // a part too tall to share the screen with the card starts at the top, and the card stands over its end
    if (el) el.scrollIntoView({ block: el.getBoundingClientRect().height + card.current!.offsetHeight + 60 > innerHeight ? 'start' : 'center', inline: 'center', behavior: 'instant' }); else scrollTo({ top: 0, behavior: 'instant' })
    measure(); next.current?.focus({ preventScroll: true })
    addEventListener('resize', measure); addEventListener('scroll', measure, true)
    return () => { removeEventListener('resize', measure); removeEventListener('scroll', measure, true) }
  }, [s, measure])

  const done = (all: boolean) => { onEnd(all); box.current?.close(); setList([]); scrollTo({ top: 0 }) }
  if (!s) return null
  return (
    <dialog ref={box} className="tour" aria-labelledby="tour-h" aria-describedby="tour-b" onCancel={(e) => { e.preventDefault(); done(false) }}>
      <div className={`spot${spot ? '' : ' none'}`} style={spot ? { transform: `translate(${spot.x}px, ${spot.y}px)`, width: spot.w, height: spot.h } : undefined} aria-hidden="true" />
      <div className="tourcard stack" ref={card} style={place ? { transform: `translate(${place.left}px, ${place.top}px)` } : { visibility: 'hidden' }}>
        <h2 id="tour-h">{s.title}</h2><p id="tour-b" aria-live="polite">{s.body}</p>
        <div className="row">
          {end && last ? <div onClickCapture={() => { onEnd(true) }}><QuickStart className="btn hot" count={10}>Solve ten questions</QuickStart></div>
            : <button type="button" ref={next} className="btn hot" onClick={() => (end ? done(true) : setI(i + 1))}>{end ? 'Got it' : i ? 'Next' : last ? 'Show me' : 'Next'}</button>}
          {i > 0 && !(end && last) && <button type="button" className="btn" onClick={() => setI(i - 1)}>Back</button>}
          {end ? last && <button type="button" className="btn" onClick={() => done(true)}>Look around first</button> : <button type="button" className="link push" onClick={() => done(false)}>Skip</button>}
        </div>
        <span className="pips" role="img" aria-label={`Step ${i + 1} of ${list.length}`}>{list.map((x, n) => <i key={x.title} className={n === i ? 'on' : ''} />)}</span>
      </div>
    </dialog>
  )
}
