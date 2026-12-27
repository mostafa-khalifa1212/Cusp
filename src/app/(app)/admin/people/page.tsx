import type { Metadata } from 'next'
import { AdminForm, RemoveAdmin } from '@/components/AdminLists'
import { Box } from '@/components/ui'
import { plural, stamp } from '@/lib/format'
import { requireAdmin, server } from '@/lib/supabase/server'
import type { Role } from '@/lib/types'

export const metadata: Metadata = { title: 'People' }
export default async function People({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const [me, { q }, db] = await Promise.all([requireAdmin(), searchParams, server()])
  const term = (q ?? '').trim().replace(/[\\%_,()"]/g, ' ').trim()
  let find = db.from('profiles').select('id,email,full_name,role,created_at', { count: 'exact' }).order('created_at', { ascending: false }).limit(100)
  if (term) find = find.or(`email.ilike.%${term}%,full_name.ilike.%${term}%`)
  const [access, people] = await Promise.all([db.from('access_list').select('email,role').order('role', { ascending: false }).order('email'), find])
  if (access.error || people.error) throw new Error((access.error ?? people.error)!.message)
  const joined = new Set((await db.from('profiles').select('email').in('email', access.data.map((a) => a.email))).data?.map((p) => p.email))
  const owner = me.role === 'owner'
  return (
    <div className="stack lg">
      <h1>People</h1>
      <Box className="stack"><h2>Admins</h2><p className="soft">Admins write and edit questions, subjects and topics. Only an owner can add or remove admins.</p>
        <table><tbody>{access.data.map((a) => <tr key={a.email}><td style={{ overflowWrap: 'anywhere' }}><b>{a.email}</b>{!joined.has(a.email) && <span className="soft small"><br />Has not signed in yet</span>}</td><td className="n">{a.role === 'owner' ? <span className="tag gold">Owner</span> : owner ? <RemoveAdmin email={a.email} /> : <span className="tag">Admin</span>}</td></tr>)}</tbody></table>
        {owner && <AdminForm />}</Box>
      <Box className="stack"><h2>Everyone</h2>
        <form className="row"><input className="field" type="search" name="q" aria-label="Search people" placeholder="Name or email" defaultValue={q} style={{ flex: '1 1 200px', width: 'auto' }} /><button className="btn">Search</button></form>
        <p className="soft">{plural(people.count ?? 0, 'person', 'people')}{(people.count ?? 0) > 100 ? ', showing the newest 100' : ''}</p>
        <table><thead><tr><th>Name</th><th className="n">Joined</th></tr></thead><tbody>{people.data.map((p) => <tr key={p.id}><td style={{ overflowWrap: 'anywhere' }}><b>{p.full_name}</b> {(p.role as Role) !== 'student' && <span className="tag">{p.role === 'owner' ? 'Owner' : 'Admin'}</span>}<br /><span className="soft small">{p.email}</span></td><td className="n">{stamp(p.created_at)}</td></tr>)}</tbody></table></Box>
    </div>
  )
}
