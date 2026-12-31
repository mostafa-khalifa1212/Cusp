import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PartyChat } from '@/components/PartyChat'
import { PartyActions, RemoveMember } from '@/components/PartyForms'
import { Box } from '@/components/ui'
import { hours, pct } from '@/lib/format'
import { call, tryCall } from '@/lib/supabase/server'
import type { Message, Party } from '@/lib/types'

export const metadata: Metadata = { title: 'Party' }
export default async function PartyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const p = await call<Party | null>('party_board', { p_party: id })
  if (!p) notFound()
  const chat = await tryCall<Message[]>('party_chat', { p_party: id })
  return (
    <div className="stack lg">
      <div className="stack"><h1>{p.name}</h1><p>Anyone with the invite link can join.{p.mine && ' Removing someone also changes the link.'}</p><PartyActions party={p.id} name={p.name} code={p.code} /></div>
      <Box className="stack"><h2>The last seven days</h2><div className="scroll"><table><thead><tr><th>Name</th><th className="n">Solved</th><th className="n">Correct</th><th className="n">Streak</th><th className="n">Time</th>{p.mine && <th><span className="sr">Remove</span></th>}</tr></thead><tbody>
        {p.members.map((m) => <tr key={m.id}><td><b>{m.name}</b> {m.me && <span className="tag gold">You</span>} {m.owner && <span className="tag">Owner</span>}</td><td className="n">{m.solved}</td><td className="n">{pct(m.correct, m.graded)}</td><td className="n">{m.streak}</td><td className="n">{hours(m.total_ms)}</td>{p.mine && <td className="n">{!m.me && <RemoveMember party={p.id} user={m.id} name={m.name} />}</td>}</tr>)}
      </tbody></table></div></Box>
      {chat && <PartyChat party={p.id} mine={p.mine} first={chat} />}
    </div>
  )
}
