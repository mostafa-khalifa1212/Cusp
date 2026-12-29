import type { MetadataRoute } from 'next'
import { SITE } from '@/lib/config'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE.name, short_name: SITE.name, description: `Question practice for ${SITE.audience}`, id: '/home', start_url: '/home', scope: '/', display: 'standalone', background_color: '#f6f4ec', theme_color: '#fffefa',
    icons: [{ src: '/art/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/art/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/art/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
    shortcuts: [{ name: 'Practice', url: '/practice' }, { name: 'Review', url: '/practice?filter=due' }],
  }
}
