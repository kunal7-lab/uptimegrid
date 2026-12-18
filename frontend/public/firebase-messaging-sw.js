/* global firebase, importScripts */
try {
  importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-app-compat.js');
  importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging-compat.js');

  const params = new URL(self.location.href).searchParams;
  const firebaseConfig = {
    apiKey: params.get('apiKey') || '',
    authDomain: params.get('authDomain') || '',
    projectId: params.get('projectId') || '',
    storageBucket: params.get('storageBucket') || '',
    messagingSenderId: params.get('messagingSenderId') || '',
    appId: params.get('appId') || '',
  };

  if (
    firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.messagingSenderId &&
    firebaseConfig.appId
  ) {
    firebase.initializeApp(firebaseConfig);
    const messaging = firebase.messaging();

    messaging.onBackgroundMessage((payload) => {
      const title = payload?.notification?.title || 'UPTIMEGRID Alert';
      const body = payload?.notification?.body || 'Emergency operational update received.';
      const data = payload?.data || {};
      const targetUrl =
        data.resourceType === 'EmergencyRequest' && data.resourceId
          ? `/app/emergency/${data.resourceId}`
          : '/app/notifications';

      self.registration.showNotification(title, {
        body,
        data: { targetUrl },
      });
    });
  }
} catch {
  // Service worker remains idle if offline or CDN unreachable
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.targetUrl || '/app/notifications';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
