import type { Metadata } from 'next'
import Link from 'next/link'
import { AdminForm, RemoveAdmin, Unblock } from '@/components/AdminLists'
import { AutoRefresh } from '@/components/Live'
import { Box, Online } from '@/components/ui'
import { ago, hours, pct, plural, stamp } from '@/lib/format'
import { call, getBlocked, requireAdmin, server, stillBanned } from '@/lib/supabase/server'
import { studyYear } from '@/lib/year'
import type { Person, Profile } from '@/lib/types'

export const metadata: Metadata = { title: 'People' }
const SORT = { seen: 'Last online', week: 'Most solved this week', solved: 'Most solved ever', correct: 'Highest % correct', joined: 'Newest' }
export default async function People({ searchParams }: { searchParams: Promise<{ q?: string; sort?: string; page?: string }> }) {
  const [me, sp, db] = await Promise.all([requireAdmin(), searchParams, server()])
  const q = String(sp.q ?? '').trim(), sort = Object.hasOwn(SORT, String(sp.sort)) ? String(sp.sort) : 'seen', page = Math.min(10000, Math.max(1, Math.floor(Number(sp.page)) || 1))
  const [access, list, blocked] = await Promise.all([
    db.from('access_list').select('email,role').order('role', { ascending: false }).order('email'),
    call<{ count: number; people: Person[] }>('admin_people', { p_search: q, p_sort: sort, p_page: page }),
    getBlocked(),
  ])
  if (access.error) throw new Error(access.error.message)
  const joined = new Set((await db.from('profiles').select('email').in('email', access.data.map((a) => a.email))).data?.map((p) => p.email))
  const rows = new Map((await db.from('profiles').select('*').in('id', list.people.map((p) => p.id))).data?.map((p) => [p.id as string, p as Profile]))
  const yearOf = (id: string) => studyYear(rows.get(id)?.class_of)
  const bans = new Map([...rows.values()].map((p) => [p.id, stillBanned(p.banned_until)]))
  const owner = me.role === 'owner'
  const to = (n: number) => `/admin/people?${new URLSearchParams({ q, sort, page: String(n) })}`
  return (
    <div className="stack lg">
      <AutoRefresh />
      <h1>People</h1>
      <Box className="stack"><h2>Everyone</h2>
        <form className="row"><input className="field" type="search" name="q" aria-label="Search people" placeholder="Name or email" defaultValue={q} style={{ flex: '1 1 200px', width: 'auto' }} /><select className="field" name="sort" aria-label="Sort by" defaultValue={sort} style={{ width: 'auto' }}>{Object.entries(SORT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select><button className="btn">Show</button></form>
        <p className="soft">{plural(list.count, 'person', 'people')}. Open a name for full statistics.</p>
        <div className="scroll"><table style={{ minWidth: 780 }}><thead><tr><th>Name</th><th className="n">Last online</th><th className="n">This week</th><th className="n">Solved</th><th className="n">Correct</th><th className="n">Streak</th><th className="n">Time</th></tr></thead>
          <tbody>{list.people.map((p) => <tr key={p.id}><td style={{ overflowWrap: 'anywhere' }}><Link href={`/admin/people/${p.id}`}><b>{p.name || p.email}</b></Link> {p.role !== 'student' && <span className="tag">{p.role === 'owner' ? 'Owner' : 'Admin'}</span>}{bans.get(p.id) && <span className="tag gold">Banned until {stamp(bans.get(p.id)!)}</span>}<br /><span className="soft small">{p.email}{yearOf(p.id) && `, year ${yearOf(p.id)}`}</span></td><td className="n">{p.online ? <><Online on /> Online</> : ago(p.last_seen)}</td><td className="n">{p.solved_week}</td><td className="n">{p.solved.toLocaleString('en')}</td><td className="n">{pct(p.correct, p.graded)}</td><td className="n">{p.streak}</td><td className="n">{hours(p.total_ms)}</td></tr>)}</tbody></table></div>
        {(page > 1 || list.count > page * 50) && <div className="row">{page > 1 && <Link className="btn sm" href={to(page - 1)}>Previous</Link>}{list.count > page * 50 && <Link className="btn sm push" href={to(page + 1)}>Next</Link>}</div>}</Box>
      <Box className="stack"><h2>Admins</h2><p className="soft">Only these accounts can open the admin pages. They write questions and see everyone’s statistics. Only an owner can add or remove admins.</p>
        <table><tbody>{access.data.map((a) => <tr key={a.email}><td style={{ overflowWrap: 'anywhere' }}><b>{a.email}</b>{!joined.has(a.email) && <span className="soft small"><br />Has not signed in yet</span>}</td><td className="n">{a.role === 'owner' ? <span className="tag gold">Owner</span> : owner ? <RemoveAdmin email={a.email} /> : <span className="tag">Admin</span>}</td></tr>)}</tbody></table>
        {owner && <AdminForm />}</Box>
      {blocked && blocked.length > 0 && <Box className="stack"><h2>Deleted and blocked</h2><p className="soft">These accounts were deleted by an admin and cannot join again. Allowing one lets them start over from zero.</p>
        <table><tbody>{blocked.map((b) => <tr key={b.email}><td style={{ overflowWrap: 'anywhere' }}><b>{b.name || b.email}</b><br /><span className="soft small">{b.email}, {stamp(b.created_at)}{b.reason && `. ${b.reason}`}</span></td><td className="n"><Unblock email={b.email} /></td></tr>)}</tbody></table></Box>}
    </div>
  )
}
