import Link from 'next/link'
import type { ReactNode } from 'react'
import { BoardAsk } from '@/components/BoardName'
import { Badges } from '@/components/Badges'
import { Heartbeat } from '@/components/Live'
import { Logo } from '@/components/Logo'
import { Nav } from '@/components/Nav'
import { News } from '@/components/News'
import { SoundButton } from '@/components/SoundButton'
import { Watch } from '@/components/Watch'
import { requireClass } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'
export default async function AppLayout({ children }: { children: ReactNode }) {
  const me = await requireClass()
  const links: [string, string][] = [['/home', 'Home'], ['/practice', 'Practice'], ['/progress', 'Progress'], ['/parties', 'Parties'], ['/account', 'Account']]
  return (
    <>
      <Heartbeat /><Watch />{me.role === 'student' && me.board_asked === false && <BoardAsk id={me.id} />}
      <header className="hdr"><div className="wrap top app"><Logo href="/home" /><Nav label="Main" links={links} /><div className="tools">{me.role !== 'student' && <Link className="btn sm" href="/admin">Admin</Link>}<Badges user={me.id} /><News staff={me.role !== 'student'} /><SoundButton /></div></div></header>
      <main className="wrap page">{children}</main>
    </>
  )
}
