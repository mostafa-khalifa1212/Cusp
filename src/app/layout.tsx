import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { preload } from 'react-dom'
import { SITE } from '@/lib/config'
import './globals.css'

export const metadata: Metadata = {
  title: { default: SITE.name, template: `%s | ${SITE.name}` },
  description: `Question practice for ${SITE.audience}, with your accuracy, timing and streak on every subject.`,
  other: { google: 'notranslate' },
  appleWebApp: { capable: true, title: SITE.name, statusBarStyle: 'default' },
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION },
}
export const viewport: Viewport = { themeColor: '#fffefa', width: 'device-width', initialScale: 1 }

export default function Root({ children }: { children: ReactNode }) {
  for (const f of ['anybody', 'familjen']) preload(`/fonts/${f}.woff2`, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' })
  // The exams are in English, and a translator changes the medical terms and can break the page while you solve.
  return <html lang="en" translate="no"><body>{children}</body></html>
}
