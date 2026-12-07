const isPath = (url) =>
  typeof url === 'string' &&
  url.startsWith('/') &&
  !url.startsWith('//') &&
  !url.includes(String.fromCharCode(92)) &&
  new URL(url, self.location.origin).origin === self.location.origin;

const text = (value, fallback) =>
  typeof value === 'string' && value ? value.slice(0, 300) : fallback;

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    return;
  }
  if (!payload || typeof payload !== 'object') return;
  const url = isPath(payload.url) ? payload.url : '/';
  event.waitUntil(
    self.registration.showNotification(text(payload.title, 'Serenite'), {
      body: text(payload.body, ''),
      tag: text(payload.tag, 'serenite'),
      data: { url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data && event.notification.data.url;
  if (!isPath(url)) return;
  const target = new URL(url, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => w.url === target);
      return open ? open.focus() : self.clients.openWindow(target);
    }),
  );
});
