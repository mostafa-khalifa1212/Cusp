import type { Metadata } from 'next'
import Link from 'next/link'
import { DeleteMe, InstallApp, Notifications, SignOut } from '@/components/AppSettings'
import { ClassPicker } from '@/components/ClassPicker'
import { BoardName } from '@/components/BoardName'
import { ShowName } from '@/components/ShowName'
import { NameForm } from '@/components/NameForm'
import { Box } from '@/components/ui'
import { mailReady, pushReady } from '@/lib/notify'
import { studyYear } from '@/lib/year'
import { getClasses, requireProfile, server } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Account' }
export default async function Account() {
  const me = await requireProfile()
  // missing until migration 0003 has run; the parts that need it stay hidden until then
  const { data: prefs } = await (await server()).from('profiles').select('tell_reminders,tell_lectures,tell_messages').eq('id', me.id).maybeSingle()
  return (
    <div className="stack lg" style={{ maxWidth: 560 }}>
      <h1>Account</h1>
      <Box className="stack lg"><p>Signed in as <b>{me.email}</b></p><NameForm id={me.id} name={me.full_name} />{me.role === 'student' && (me.nickname ? <BoardName id={me.id} name={me.full_name} nickname={me.nickname} real={me.board_asked ? me.show_name! : null} /> : me.show_name !== undefined && <ShowName id={me.id} on={me.show_name} />)}<SignOut /></Box>
      {me.class_of !== undefined && <Box className="stack"><h2>Your class</h2><p>{studyYear(me.class_of) ? <>You are in <b>year {studyYear(me.class_of)}</b>. It moves up every September, and Cusp asks you then if you are repeating.</> : 'You see the subjects of every year.'}</p><ClassPicker id={me.id} value={me.class_of} check={me.class_checked !== undefined} only={me.only_subjects} choices={await getClasses()} /></Box>}
      {prefs && pushReady && <Notifications id={me.id} prefs={prefs} email={mailReady ? me.tell_email : undefined} />}
      <InstallApp />
      <Box className="stack"><h2>New here?</h2><p>A quick tour of where everything is.</p><div><Link className="btn" href="/home?tour=1">Show me around</Link></div></Box>
      <Box className="stack"><h2>Your information</h2><p>Cusp’s admins can see your name, email, class, practice statistics and when you were last online. Other students see your numbers in a party you join, and on the weekly board if you are in the top 3, under your real name or a nickname. <Link href="/privacy">Privacy policy</Link></p>{prefs && me.role !== 'owner' && <div><DeleteMe /></div>}</Box>
    </div>
  )
}
