'use client'
import Link from 'next/link'
import { useState } from 'react'
import { nth, plural } from '@/lib/format'
import { CreateParty, JoinByLink } from './PartyForms'
import { Box } from './ui'

/** The busiest party comes first. */
export type Ranked = { id: string; name: string; unread: number; people: { place: number; name: string; me: boolean; correct: number }[] }
const SHOW = 5

/** This week's order in one party, with a list to look at another. */
export function PartyRank({ list }: { list: Ranked[] }) {
  const [id, setId] = useState(list[0].id)
  const p = list.find((x) => x.id === id) ?? list[0]
  const top = p.people.slice(0, SHOW), me = p.people.find((x) => x.me), out = me && me.place > SHOW ? [...top, me] : top
  const others = list.filter((x) => x !== p).reduce((n, x) => n + x.unread, 0)
  return <Box className="stack">
    {list.length > 1 ? <select className="field" aria-label="Which party" value={p.id} onChange={(e) => setId(e.target.value)}>{list.map((x) => <option key={x.id} value={x.id}>{x.name}{x.unread ? ` (${x.unread} new)` : ''}</option>)}</select> : <h3>{p.name}</h3>}
    <ol className="ranks">{out.map((x) => <li key={x.place} className={x.me ? 'me' : ''}><i className={x.correct ? `r${x.place}` : ''}><span className="sr">{nth(x.place)}</span><span aria-hidden="true">{x.correct ? x.place : '–'}</span></i><b>{x.name}{x.me && ' (you)'}</b><span><b>{x.correct.toLocaleString('en')}</b> right</span></li>)}</ol>
    {p.people.length > out.length && <p className="small soft">and {plural(p.people.length - out.length, 'more person').replace('persons', 'people')}</p>}
    {p.people.length === 1 && <p className="small">You are the only one here. Open the party to invite your friends.</p>}
    <div className="row"><Link className="btn sm" href={`/parties/${p.id}`}>Open party</Link>{p.unread > 0 && <span className="tag gold">{plural(p.unread, 'new message')}</span>}{others > 0 && <span className="small soft">{plural(others, 'new message')} in other parties</span>}</div>
    <p className="soft small">Right answers since Saturday, each question once, written ones too.</p>
  </Box>
}

/** For someone who is in no party yet. */
export function NoParty() {
  const [how, setHow] = useState<'' | 'new' | 'join'>('')
  return <Box className="stack">
    <h3>Study with your friends</h3>
    <p>In a party you see who got the most questions right this week, and you can write to each other.</p>
    <div className="row"><button type="button" className={`btn${how === 'join' ? '' : ' hot'}`} aria-expanded={how === 'new'} onClick={() => setHow('new')}>Create a party</button><button type="button" className={`btn${how === 'join' ? ' hot' : ''}`} aria-expanded={how === 'join'} onClick={() => setHow('join')}>Join a party</button></div>
    {how === 'new' && <CreateParty />}{how === 'join' && <JoinByLink />}
  </Box>
}
