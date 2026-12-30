/* August Service Worker — Standards-based Web Push & Tap Routing */
/* Minimizes lock-screen content by default; never marks work complete on open or dismiss. */

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "August",
    body: "You have a reminder",
    tag: "august-reminder",
    url: "/",
    occurrenceKey: "",
    activityId: "",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === "object") {
        payload = {
          title: typeof parsed.title === "string" && parsed.title.trim() ? parsed.title.trim() : "August",
          body: typeof parsed.body === "string" && parsed.body.trim() ? parsed.body.trim() : "You have a reminder",
          tag: typeof parsed.tag === "string" && parsed.tag.trim() ? parsed.tag.trim() : "august-reminder",
          url: typeof parsed.url === "string" && parsed.url.startsWith("/") ? parsed.url : "/",
          occurrenceKey: typeof parsed.occurrenceKey === "string" ? parsed.occurrenceKey : "",
          activityId: typeof parsed.activityId === "string" ? parsed.activityId : "",
        };
      }
    } catch {
      const rawText = event.data.text();
      if (rawText) payload.body = rawText.slice(0, 140);
    }
  }

  const options = {
    body: payload.body,
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag: payload.tag,
    renotify: true,
    requireInteraction: false,
    data: {
      url: payload.url,
      occurrenceKey: payload.occurrenceKey,
      activityId: payload.activityId,
      displayedAt: new Date().toISOString(),
    },
  };

  event.waitUntil(
    self.registration.showNotification(payload.title, options).then(async () => {
      // Notify any open clients so in-app UI can reflect displayed status honestly
      const allClients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of allClients) {
        client.postMessage({
          type: "AUGUST_REMINDER_DISPLAYED",
          occurrenceKey: payload.occurrenceKey,
          activityId: payload.activityId,
        });
      }
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const targetUrl = typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/";

  // Opening a notification NEVER completes work — it routes to the authorized activity/Home item.
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ("focus" in client) {
          client.postMessage({
            type: "AUGUST_REMINDER_OPENED",
            occurrenceKey: data.occurrenceKey || "",
            activityId: data.activityId || "",
            url: targetUrl,
          });
          if ("navigate" in client && typeof client.navigate === "function") {
            return client.navigate(targetUrl).then(() => client.focus()).catch(() => client.focus());
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});

// Clear displayed notifications on sign-out or account switch to prevent cross-account exposure
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "AUGUST_CLEAR_NOTIFICATIONS") {
    event.waitUntil(
      self.registration.getNotifications().then((list) => {
        for (const n of list) n.close();
      }),
    );
  }
});
