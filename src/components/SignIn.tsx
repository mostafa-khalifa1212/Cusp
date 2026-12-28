'use client'
import { useState } from 'react'
import { SITE } from '@/lib/config'
import { browser } from '@/lib/supabase/client'

export function SignIn({ next }: { next: string }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const go = async (provider: 'azure' | 'google') => {
    setBusy(true); setErr('')
    const { error } = await (await browser()).auth.signInWithOAuth({ provider, options: {
      redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
      ...(provider === 'azure' ? { scopes: 'email', queryParams: { prompt: 'select_account', domain_hint: SITE.domain } } : { queryParams: { prompt: 'select_account' } }),
    } })
    if (error) { setErr(error.message); setBusy(false) }
  }
  const cls = (first: boolean) => `btn${first ? ' hot' : ''}`
  const google = (
    <button type="button" className={cls(!SITE.microsoftReady)} style={{ minHeight: 56 }} disabled={busy} onClick={() => go('google')}>
      <svg width="24" height="24" viewBox="-3 -3 24 24" aria-hidden="true"><circle cx="9" cy="9" r="12" fill="#fff" /><path fill="#4285f4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92a8.78 8.78 0 0 0 2.68-6.62z" /><path fill="#34a853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" /><path fill="#fbbc05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1z" /><path fill="#ea4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" /></svg>
      Continue with Google
    </button>
  )
  const microsoft = (
    <button type="button" className={cls(SITE.microsoftReady)} style={{ minHeight: 56 }} disabled={busy} onClick={() => go('azure')}>
      <svg width="20" height="20" viewBox="0 0 21 21" aria-hidden="true"><path fill="#f25022" d="M0 0h10v10H0z" /><path fill="#7fba00" d="M11 0h10v10H11z" /><path fill="#00a4ef" d="M0 11h10v10H0z" /><path fill="#ffb900" d="M11 11h10v10H11z" /></svg>
      Continue with Microsoft
    </button>
  )
  return (
    <div className="stack">
      {SITE.microsoftReady ? <>{microsoft}{google}</> : <>{google}{microsoft}<p className="soft small">Microsoft works only after the faculty’s IT approves Cusp. If it says “Need admin approval”, use Google.</p></>}
      {err && <p className="err" role="alert">{err}</p>}
    </div>
  )
}
