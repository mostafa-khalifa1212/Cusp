import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { SITE } from '@/lib/config'
import './globals.css'

export const metadata: Metadata = {
  title: { default: SITE.name, template: `%s | ${SITE.name}` },
  description: `Question practice for ${SITE.audience}, with your accuracy, timing and streak on every subject.`,
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION },
}
export const viewport: Viewport = { themeColor: '#f4f2ec', width: 'device-width', initialScale: 1 }

export default function Root({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>
}
