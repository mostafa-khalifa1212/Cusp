'use client'
import Link, { useLinkStatus } from 'next/link'
import { usePathname } from 'next/navigation'

/** Shows that a click was heard while the next page is on its way. A loading.tsx would hold the finished page back for 300 ms. */
const Wait = () => useLinkStatus().pending && <span className="wait" aria-hidden="true" />

export function Nav({ links, className, label }: { links: [string, string][]; className?: string; label: string }) {
  const path = usePathname()
  const on = links.map(([h]) => h).filter((h) => path === h || path.startsWith(`${h}/`)).sort((a, b) => b.length - a.length)[0]
  return <nav aria-label={label} className={className}>{links.map(([h, t]) => <Link key={h} href={h} className={className === 'subnav' ? 'btn sm' : undefined} aria-current={h === on ? 'page' : undefined}>{t}<Wait /></Link>)}</nav>
}
