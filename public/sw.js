/* August Service Worker — Web Push, Minimal Offline /capture Shell & Background Sync */
/* Minimizes lock-screen content by default; never marks work complete on open or dismiss. */
/* Never caches personalized HTML, /api/* responses, auth tokens, or private notes. */

const CAPTURE_SHELL_CACHE = "august-capture-shell-v21";
const STATIC_ASSETS = ["/capture", "/manifest.webmanifest", "/icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CAPTURE_SHELL_CACHE)
      .then((cache) =>
        Promise.all(
          STATIC_ASSETS.map((url) =>
            fetch(url, { credentials: "omit", cache: "no-store" })
              .then((res) => {
                if (res.ok && res.type === "basic") {
                  return cache.put(url, res);
                }
                return undefined;
              })
              .catch(() => undefined),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("august-capture-shell-") && k !== CAPTURE_SHELL_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// Cache ONLY static Next.js chunks + unauthenticated /capture shell so offline capture boots cleanly.
// Strictly bypasses /api/*, auth routes, and all other dynamic pages.
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) return;

  // Static JS/CSS/font bundles needed for offline /capture hydration
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.open(CAPTURE_SHELL_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        try {
          const fresh = await fetch(req);
          if (fresh.ok && fresh.type === "basic") {
            cache.put(req, fresh.clone()).catch(() => {});
          }
          return fresh;
        } catch {
          return new Response("", { status: 503 });
        }
      }),
    );
    return;
  }

  // Minimal /capture navigation shell (network-first, static shell fallback when offline)
  if (req.mode === "navigate" && url.pathname === "/capture") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && res.type === "basic") {
            const copy = res.clone();
            caches.open(CAPTURE_SHELL_CACHE).then((c) => c.put("/capture", copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match("/capture");
          return cached || new Response("Offline — reopen August when connected.", { status: 503 });
        }),
    );
  }
});

// Background Sync — wakes open August clients to drain their account-scoped IndexedDB outbox.
self.addEventListener("sync", (event) => {
  if (event.tag !== "august-capture-outbox") return;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        client.postMessage({ type: "AUGUST_OUTBOX_DRAIN_REQUEST" });
      }
    }),
  );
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
