'use client'
import Link from 'next/link'
import { useSignedIn } from './Cta'
import { SignIn } from './SignIn'

export function HeroCard() {
  const me = useSignedIn()
  return me
    ? <div className="box card stack"><h2>Welcome back</h2><p>Your streak, your subjects and your parties are where you left them.</p><Link className="big" href="/home">Open Cusp</Link></div>
    : <div className="box card stack"><h2>Start climbing</h2><SignIn next="/home" /><p className="soft small">By signing in you agree to the <Link href="/terms">terms of service</Link> and the <Link href="/privacy">privacy policy</Link>.</p></div>
}
