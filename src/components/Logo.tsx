import Link from 'next/link'
import { SITE } from '@/lib/config'

/** A molar whose three roots are cusps. `light` is for blue paper. */
export const Mark = ({ light, size = 38 }: { light?: boolean; size?: number }) => (
  <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
    <clipPath id="cusp-neck"><path d="M0 0h64v30H0z" /></clipPath>
    <path d="M6.900 29.900C16 31.500 18.500 43 19.500 54 22 43 25 33 32 30zM57.100 29.900C48 31.500 45.500 43 44.500 54 42 43 39 33 32 30z" fill={light ? '#fff' : 'var(--blue)'} />
    <path d="M18 30C27.500 33 30 46 32 62 34 46 36.500 33 46 30z" fill="var(--gold)" />
    <path d="M12 34C2 22 4.500 6.500 14 5 21 4 25.500 10.500 32 10.500S43 4 50 5C59.500 6.500 62 22 52 34" clipPath="url(#cusp-neck)" fill="none" stroke={light ? '#fff' : 'var(--ink)'} strokeWidth="4.4" strokeLinejoin="round" />
  </svg>
)
export const Logo = ({ href = '/', light }: { href?: string; light?: boolean }) => <Link className="logo" href={href}><Mark light={light} />{SITE.name}</Link>
