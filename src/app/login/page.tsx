import type { Metadata } from 'next'
import Link from 'next/link'
import { SignIn } from '@/components/SignIn'
import { Box } from '@/components/ui'
import { SITE } from '@/lib/config'
import { configured } from '@/lib/supabase/env'

export const metadata: Metadata = { title: 'Sign in' }
const ERR: Record<string, string> = {
  'not-allowed': `That account can’t join. Use a Google account, or your @${SITE.domain} Microsoft account.`,
  failed: 'Sign-in did not finish. Please try again.',
}
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams
  return (
    <>
      <header className="hdr"><div className="wrap top"><Link className="logo" href="/">{SITE.name}</Link></div></header>
      <main className="wrap page" style={{ maxWidth: 560 }}>
        <Box className="stack lg">
          <div className="stack"><h1>Sign in</h1>{SITE.microsoftReady ? <p>Use your faculty Microsoft 365 account, the one ending in <b>@{SITE.domain}</b>, or a Google account.</p> : <p>Use your Google account. Always pick the same one, because your progress is saved to it.</p>}</div>
          {error && <p className="err" role="alert">{ERR[error] ?? ERR.failed}</p>}
          {configured ? <SignIn next={typeof next === 'string' ? next : '/home'} /> : <p className="err">Cusp is not connected to its database yet. Follow SETUP.md.</p>}
          <p className="soft small">By signing in you agree to the <Link href="/terms">terms of service</Link> and the <Link href="/privacy">privacy policy</Link>.</p>
        </Box>
      </main>
    </>
  )
}
