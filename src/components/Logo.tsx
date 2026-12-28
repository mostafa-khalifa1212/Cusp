import Link from 'next/link'
import { SITE } from '@/lib/config'

/** An upper molar: three roots that are cusps, and an open crown below. `light` is for blue paper. */
export const Mark = ({ light, size = 38 }: { light?: boolean; size?: number }) => (
  <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
    <path d="M8 36C16.500 34 18.500 25 19.500 13c1.500 12 4 21 11.500 23zM33 36c7.500-2 10-11 11.500-23 1 12 3 21 11.500 23z" fill={light ? '#fff' : 'var(--blue)'} />
    <path d="M17 36C28 33 31 20 32 4c1 16 4 29 15 32z" fill="var(--gold)" />
    <path d="M10 40.500C5 48 8 59 15.500 59.500 22 60 26 54.500 32 54.500S42 60 48.500 59.500C56 59 59 48 54 40.500" fill="none" stroke={light ? '#fff' : 'var(--ink)'} strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)
export const Logo = ({ href = '/', light }: { href?: string; light?: boolean }) => <Link className="logo" href={href}><Mark light={light} />{SITE.name}</Link>
