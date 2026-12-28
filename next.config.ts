import type { NextConfig } from 'next'

const config: NextConfig = {
  poweredByHeader: false,
  async headers() {
    // These files never change: a new version gets a new name, so browsers may keep them.
    const keep = [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }]
    return [{ source: '/fonts/:file*', headers: keep }, { source: '/art/:file*', headers: keep }, { source: '/badges/:file*', headers: keep }, { source: '/:path*', headers: [
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    ] }]
  },
}
export default config
