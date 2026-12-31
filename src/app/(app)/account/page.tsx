import type { Metadata } from 'next'
import Link from 'next/link'
import { DeleteMe, InstallApp, Notifications, SignOut } from '@/components/AppSettings'
import { NameForm } from '@/components/NameForm'
import { Box } from '@/components/ui'
import { pushReady } from '@/lib/notify'
import { requireProfile, server } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Account' }
export default async function Account() {
  const me = await requireProfile()
  // missing until migration 0003 has run; the parts that need it stay hidden until then
  const { data: prefs } = await (await server()).from('profiles').select('tell_reminders,tell_lectures,tell_messages').eq('id', me.id).maybeSingle()
  return (
    <div className="stack lg" style={{ maxWidth: 560 }}>
      <h1>Account</h1>
      <Box className="stack lg"><p>Signed in as <b>{me.email}</b></p><NameForm id={me.id} name={me.full_name} /><SignOut /></Box>
      {prefs && pushReady && <Notifications id={me.id} prefs={prefs} />}
      <InstallApp />
      <Box className="stack"><h2>New here?</h2><p>A quick tour of where everything is.</p><div><Link className="btn" href="/home?tour=1">Show me around</Link></div></Box>
      <Box className="stack"><h2>Your information</h2><p>Cusp’s admins can see your name, email, practice statistics and when you were last online. Other students see your numbers only in a party you join. <Link href="/privacy">Privacy policy</Link></p>{prefs && me.role !== 'owner' && <div><DeleteMe /></div>}</Box>
    </div>
  )
}
