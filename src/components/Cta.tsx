'use client'
import Link from 'next/link'
import { useSyncExternalStore } from 'react'

const quiet = () => () => {}
const signedIn = () => /(^|; )sb-[^=;]+-auth-token(\.\d+)?=/.test(document.cookie)
/** The front page is the same file for everyone, so the browser itself works out whether you are signed in. */
export function Cta({ className, text, back }: { className: string; text: string; back: string }) {
  const me = useSyncExternalStore(quiet, signedIn, () => false)
  return <Link className={className} href={me ? '/home' : '/login'}>{me ? back : text}</Link>
}
