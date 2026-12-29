import Link from 'next/link'
import type { ReactNode } from 'react'
import { Badges } from '@/components/Badges'
import { Heartbeat } from '@/components/Live'
import { Logo } from '@/components/Logo'
import { Nav } from '@/components/Nav'
import { SoundButton } from '@/components/SoundButton'
import { Watch } from '@/components/Watch'
import { requireProfile } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'
export default async function AppLayout({ children }: { children: ReactNode }) {
  const me = await requireProfile()
  const links: [string, string][] = [['/home', 'Home'], ['/practice', 'Practice'], ['/progress', 'Progress'], ['/parties', 'Parties'], ['/account', 'Account']]
  return (
    <>
      <Heartbeat /><Watch />
      <header className="hdr"><div className="wrap top app"><Logo href="/home" /><Nav label="Main" links={links} /><div className="tools">{me.role !== 'student' && <Link className="btn sm" href="/admin">Admin</Link>}<Badges user={me.id} /><SoundButton /></div></div></header>
      <main className="wrap page">{children}</main>
    </>
  )
}
