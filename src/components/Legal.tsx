import Link from 'next/link'
import type { ReactNode } from 'react'
import { SITE } from '@/lib/config'
import { Box } from './ui'

const EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL
/** Where to write to. Set NEXT_PUBLIC_CONTACT_EMAIL to show an address here. */
export const Contact = () => EMAIL ? <a className="link" href={`mailto:${EMAIL}`}>{EMAIL}</a> : <>the support address shown on Google’s sign-in screen for {SITE.name}</>
export const LegalLinks = () => <><Link className="link" href="/privacy">Privacy policy</Link><Link className="link" href="/terms">Terms of service</Link></>

export function Legal({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <header className="hdr"><div className="wrap top"><Link className="logo" href="/">{SITE.name}</Link></div></header>
      <main className="wrap page legal"><h1>{title}</h1><p className="soft">In effect from 27 December 2026</p><Box className="stack">{children}</Box><div className="row"><Link className="link" href="/">Home</Link><LegalLinks /></div></main>
    </>
  )
}
