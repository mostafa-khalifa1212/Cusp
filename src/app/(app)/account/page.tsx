import type { Metadata } from 'next'
import Link from 'next/link'
import { NameForm } from '@/components/NameForm'
import { Box } from '@/components/ui'
import { requireProfile } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Account' }
export default async function Account() {
  const me = await requireProfile()
  return <div className="stack lg" style={{ maxWidth: 560 }}><h1>Account</h1><Box className="stack lg"><p>Signed in as <b>{me.email}</b></p><NameForm id={me.id} name={me.full_name} /><p className="soft">Cusp’s admins can see your name, email, practice statistics and when you were last online. Other students see your numbers only in a party you join. <Link href="/privacy">Privacy policy</Link></p><form action="/auth/signout" method="post"><button className="btn">Sign out</button></form></Box></div>
}
