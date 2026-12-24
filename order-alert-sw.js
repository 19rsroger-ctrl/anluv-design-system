self.addEventListener('push', event => {
  const {test,tag} = event.data.json();
  event.waitUntil(self.registration.showNotification(test ? 'ANLUV · Avisos activados' : 'ANLUV · Nuevo pedido', {
    body: test ? 'Este dispositivo recibirá los avisos de pedidos web.' : 'Abre Pedidos para revisar los detalles.',
    icon: '/assets/brand/touch.png',
    tag
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({type:'window'});
    const panel = windows.find(w => new URL(w.url).pathname === '/admin.html');
    if (!panel) return self.clients.openWindow('/admin.html#pedidos');
    panel.postMessage('open-orders');
    return panel.focus();
  })());
});
