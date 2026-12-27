'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

export function Nav({ links, className, label }: { links: [string, string][]; className?: string; label: string }) {
  const path = usePathname()
  const on = links.map(([h]) => h).filter((h) => path === h || path.startsWith(`${h}/`)).sort((a, b) => b.length - a.length)[0]
  return <nav aria-label={label} className={className}>{links.map(([h, t]) => <Link key={h} href={h} className={className === 'subnav' ? 'btn sm' : undefined} aria-current={h === on ? 'page' : undefined}>{t}</Link>)}</nav>
}
