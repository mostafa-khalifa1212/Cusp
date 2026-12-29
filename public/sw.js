// Notifications, and a friendly page when there is no internet. Nothing else is kept.
const OFFLINE = '/offline.html'
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open('cusp-1').then((c) => c.add(OFFLINE))) })
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => { if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE))) })
self.addEventListener('push', (e) => {
  const n = e.data ? e.data.json() : {}
  e.waitUntil(self.registration.showNotification(n.title || 'Cusp', { body: n.body, tag: n.tag, icon: '/art/icon-192.png', badge: '/art/badge.png', data: { url: n.url || '/home' } }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = new URL(e.notification.data.url, self.location.origin).href
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (all) => {
    const open = all.find((c) => c.url === url) || all.find((c) => !c.url.includes('/session/')) // never leave a running exam
    if (!open) return self.clients.openWindow(url)
    await open.focus()
    if (open.url !== url) return open.navigate(url).catch(() => self.clients.openWindow(url))
  }))
})
