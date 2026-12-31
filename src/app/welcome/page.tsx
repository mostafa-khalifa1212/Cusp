import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { ClassPicker } from '@/components/ClassPicker'
import { Logo } from '@/components/Logo'
import { SheetBg } from '@/components/ui'
import { getClasses, requireProfile } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Welcome' }
export const dynamic = 'force-dynamic'
/** The first page after joining. The rest of the site waits until someone has chosen their class. */
export default async function Welcome({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const [me, { next }] = await Promise.all([requireProfile(), searchParams])
  const to = typeof next === 'string' && /^\/(?![/\\])/.test(next) && !next.startsWith('/welcome') ? next : '/home'
  if (me.class_of !== null) redirect(to) // chosen already, or migration 0006 has not run
  return (
    <main className="sheet gate"><SheetBg live />
      <div className="box card wide stack lg">
        <Logo href="/welcome" />
        <div className="stack"><h1>Make Cusp yours</h1><p>Choose your class once. Your year moves up every September.</p></div>
        <ClassPicker id={me.id} value={null} check={me.class_checked !== undefined} only={me.only_subjects} choices={await getClasses()} name={me.full_name} next={to} />
      </div>
    </main>
  )
}
