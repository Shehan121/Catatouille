// Opens the app without a connection and shows reminder notifications.
// It never touches /api: pantry data must come from the server or be marked as a copy.

// The build fills these in, see offlineShell in vite.config.ts. They stay empty in development.
const version = 'development'
const files = []

const cachePrefix = 'catatouille-shell-'
const cacheName = cachePrefix + version
const navigationTimeoutMs = 4000

self.addEventListener('install', (event) => {
  if (files.length === 0) return
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName)
    await cache.addAll(files.map((file) => new Request(file, { cache: 'reload' })))
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(cachePrefix) && name !== cacheName) await caches.delete(name)
    }
    await self.clients.claim()
  })())
})

/** The newest page when the server answers in time, otherwise the stored one. */
async function openPage(request) {
  const stored = await caches.match('/index.html', { cacheName })
  if (!stored) return await fetch(request)
  try {
    const response = await fetch(request, { signal: AbortSignal.timeout(navigationTimeoutMs) })
    // A proxy answers with an error of its own when the server behind it is down.
    return response.status >= 500 ? stored : response
  } catch {
    return stored
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (files.length === 0 || request.method !== 'GET' || url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return

  if (request.mode === 'navigate') {
    event.respondWith(openPage(request))
  } else if (files.includes(url.pathname)) {
    event.respondWith((async () => (await caches.match(url.pathname, { cacheName })) ?? fetch(request))())
  }
})

// Android browsers only allow notifications from a service worker.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    if (windows.length > 0) {
      await windows[0].focus()
      return
    }
    await self.clients.openWindow('/')
  })())
})
