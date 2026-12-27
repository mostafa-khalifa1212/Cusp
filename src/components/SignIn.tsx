'use client'
import { useState } from 'react'
import { SITE } from '@/lib/config'
import { browser } from '@/lib/supabase/client'

export function SignIn({ next }: { next: string }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const go = async (provider: 'azure' | 'google') => {
    setBusy(true); setErr('')
    const { error } = await browser().auth.signInWithOAuth({ provider, options: {
      redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
      ...(provider === 'azure' ? { scopes: 'email', queryParams: { prompt: 'select_account', domain_hint: SITE.domain } } : { queryParams: { prompt: 'select_account' } }),
    } })
    if (error) { setErr(error.message); setBusy(false) }
  }
  return (
    <div className="stack">
      <button type="button" className="btn hot" style={{ minHeight: 56 }} disabled={busy} onClick={() => go('azure')}>
        <svg width="20" height="20" viewBox="0 0 21 21" aria-hidden="true"><path fill="#f25022" d="M0 0h10v10H0z" /><path fill="#7fba00" d="M11 0h10v10H11z" /><path fill="#00a4ef" d="M0 11h10v10H0z" /><path fill="#ffb900" d="M11 11h10v10H11z" /></svg>
        Continue with Microsoft
      </button>
      <p className="soft small">Been given admin access on a Gmail address? <button type="button" className="link" disabled={busy} onClick={() => go('google')}>Use Google</button></p>
      {err && <p className="err" role="alert">{err}</p>}
    </div>
  )
}
