import Link from 'next/link'
import type { ReactNode } from 'react'
import { Heartbeat } from '@/components/Live'
import { Logo } from '@/components/Logo'
import { Nav } from '@/components/Nav'
import { requireProfile } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'
export default async function AppLayout({ children }: { children: ReactNode }) {
  const me = await requireProfile()
  const links: [string, string][] = [['/home', 'Home'], ['/practice', 'Practice'], ['/progress', 'Progress'], ['/parties', 'Parties'], ['/account', 'Account']]
  return (
    <>
      <Heartbeat />
      <header className="hdr"><div className="wrap top app"><Logo href="/home" /><Nav label="Main" links={links} />{me.role !== 'student' && <Link className="btn sm" href="/admin">Admin</Link>}</div></header>
      <main className="wrap page">{children}</main>
    </>
  )
}
