// Shows reminder notifications (Android browsers only allow them from a service worker)
// and brings Catatouille to the front when one is opened. It does not cache anything.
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
