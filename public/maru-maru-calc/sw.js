// The site used to stand here and has moved up to the top of the host, where it has a service
// worker of its own (scripts/service-worker.js). A browser that was here before still has the old
// one, and fetches this in its place: it does nothing but take itself away.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.registration.unregister()));
