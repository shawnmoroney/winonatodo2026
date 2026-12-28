const cacheName = 'winnoa-todo-app-v1'

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName)
      const shellResponse = await fetch('/')
      if (!shellResponse.ok) {
        throw new Error(`Unable to cache the app shell: ${shellResponse.status}`)
      }

      await cache.put('/', shellResponse.clone())
      const html = await shellResponse.text()
      const assetPaths = Array.from(
        html.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css))["']/g),
        (match) => match[1],
      ).filter(Boolean)

      await cache.addAll(assetPaths)
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys()
      await Promise.all(
        cacheNames
          .filter((name) => name.startsWith('winnoa-todo-app-') && name !== cacheName)
          .map((name) => caches.delete(name)),
      )
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  const requestUrl = new URL(request.url)
  if (
    request.method !== 'GET' ||
    requestUrl.origin !== self.location.origin ||
    requestUrl.pathname.startsWith('/api/') ||
    requestUrl.pathname === '/sw.js'
  ) {
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request)
          if (response.ok) {
            const cache = await caches.open(cacheName)
            await cache.put('/', response.clone())
          }
          return response
        } catch {
          const cachedShell = await caches.match('/')
          return cachedShell ?? Response.error()
        }
      })(),
    )
    return
  }

  if (['script', 'style', 'image', 'font'].includes(request.destination)) {
    event.respondWith(
      (async () => {
        const cachedResponse = await caches.match(request)
        if (cachedResponse) {
          return cachedResponse
        }

        const response = await fetch(request)
        if (response.ok) {
          const cache = await caches.open(cacheName)
          await cache.put(request, response.clone())
        }
        return response
      })(),
    )
  }
})
