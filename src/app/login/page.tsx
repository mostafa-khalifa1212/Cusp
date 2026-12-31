import type { Metadata } from 'next'
import Link from 'next/link'
import { Logo } from '@/components/Logo'
import { SignIn } from '@/components/SignIn'
import { SheetBg } from '@/components/ui'
import { SITE } from '@/lib/config'
import { stamp } from '@/lib/format'
import { configured } from '@/lib/supabase/env'
import { getProfile } from '@/lib/supabase/server'

type Props = { searchParams: Promise<{ next?: string; error?: string }> }
const invited = (next: unknown) => typeof next === 'string' && next.startsWith('/join/')
/** An invite link lands here when signed out, so this is also what a chat app shows as its preview. */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  return invited((await searchParams).next) ? { title: 'Join a study party', description: 'A friend invited you to their study party on Cusp.' } : { title: 'Sign in' }
}
const ERR: Record<string, string> = {
  'not-allowed': `That account can’t join. Use a Google account, or your @${SITE.domain} Microsoft account. Accounts that an admin deleted can’t come back.`,
  failed: 'Sign-in did not finish. Please try again.',
}
export default async function Login({ searchParams }: Props) {
  const { next, error } = await searchParams
  const me = error === 'banned' ? await getProfile() : null
  const banned = me?.banned_until && `This account is banned until ${stamp(me.banned_until)}.${me.ban_reason ? ` Reason: ${me.ban_reason}` : ''}`
  return (
    <main className="sheet gate"><SheetBg live />
      <div className="box card stack lg">
          <Logo />
          <div className="stack"><h1>{invited(next) ? 'Sign in to join the party' : 'Sign in'}</h1>{SITE.microsoftReady ? <p>Use your faculty Microsoft 365 account, the one ending in <b>@{SITE.domain}</b>, or a Google account.</p> : <p>Use your Google account. Always pick the same one, because your progress is saved to it.</p>}</div>
          {error && (error !== 'banned' || banned) && <p className="err" role="alert">{banned || (ERR[error] ?? ERR.failed)}</p>}
          {configured ? <SignIn next={typeof next === 'string' ? next : '/home'} /> : <p className="err">Cusp is not connected to its database yet. Follow SETUP.md.</p>}
          <p className="soft small">By signing in you agree to the <Link href="/terms">terms of service</Link> and the <Link href="/privacy">privacy policy</Link>.</p>
      </div>
    </main>
  )
}
