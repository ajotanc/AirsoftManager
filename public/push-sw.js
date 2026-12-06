// Notificações push: importado pelo service worker do PWA (vite.config.ts, workbox.importScripts)
// e registrado sozinho no desenvolvimento, onde o PWA não gera service worker.
// sozinho (desenvolvimento) a versão nova ficaria esperando todas as abas fecharem
self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("push", (event) => {
  const { title, body, url } = event.data?.json() ?? {};
  event.waitUntil(
    self.registration.showNotification(title || "Aviso do time", {
      body,
      // ícone grande: a logo; o selo pequeno da barra de status usa só o recorte, e o sistema pinta conforme o tema
      icon: "/images/pwa/pwa-192x192.png",
      badge: "/images/notification/stars-icon-white.png",
      data: { url: url || "/dashboard" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/dashboard", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (windows) => {
      const [open] = windows;
      if (!open) return self.clients.openWindow(target);
      await open.focus();
      // navigate falha em janela que este service worker não controla
      return open.navigate(target).catch(() => self.clients.openWindow(target));
    }),
  );
});
