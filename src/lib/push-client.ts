"use client";

export type PushSupportState =
  | "supported"
  | "ios_install_required"
  | "denied"
  | "insecure_context"
  | "unsupported"
  | "unconfigured";

export type PushClientStatus = {
  state: PushSupportState;
  permission: NotificationPermission | "unsupported";
  subscribed: boolean;
  serverConfigured: boolean;
  deviceCount: number;
  devices: Array<{ id: string; deviceLabel: string; platform: string; lastSeenAt: string }>;
  isIos: boolean;
  isStandalone: boolean;
  channelLabel: string;
};

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function getDeviceInAppOnlyLabel(
  platformOverride?: { isDesktop?: boolean; supported?: boolean; denied?: boolean; isIosUninstalled?: boolean },
): string {
  if (platformOverride?.isIosUninstalled) {
    return "In August only · Add to Home Screen for iPhone alerts";
  }
  const isDesktop =
    platformOverride?.isDesktop ??
    (typeof navigator !== "undefined" &&
      !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent || ""));
  if (isDesktop) {
    if (platformOverride?.denied) {
      return "In August only · Desktop alerts blocked";
    }
    return "In August only · Enable desktop alerts";
  }
  return "In August only · No phone alert";
}

export function detectDevicePlatform(): { isIos: boolean; isStandalone: boolean; isDesktop: boolean; label: string; platform: string } {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return { isIos: false, isStandalone: false, isDesktop: true, label: "Browser", platform: "web" };
  }
  const ua = navigator.userAgent || "";
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isStandalone =
    window.matchMedia?.("(display-mode: standalone)")?.matches === true ||
    Boolean((navigator as unknown as { standalone?: boolean }).standalone);
  const isAndroid = /Android/i.test(ua);
  const isDesktop = !isIos && !isAndroid;
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Chrome\//.test(ua)
      ? "Chrome"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Safari\//.test(ua)
          ? "Safari"
          : "Browser";
  const os = isIos ? "iPhone/iPad" : isAndroid ? "Android" : /Mac/.test(ua) ? "Mac" : /Win/.test(ua) ? "Windows" : "Desktop";
  return {
    isIos,
    isStandalone,
    isDesktop,
    label: `${browser} on ${os}`,
    platform: isIos ? "ios_pwa" : isAndroid ? "android_web" : "desktop_web",
  };
}

export async function registerAugustServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null;
  if (!window.isSecureContext) return null;
  try {
    const reg = await navigator.serviceWorker.register("/sw.js", {
      scope: "/",
      updateViaCache: "none",
    });
    return reg;
  } catch {
    return null;
  }
}

export async function getPushClientStatus(): Promise<PushClientStatus> {
  const dev = detectDevicePlatform();
  if (typeof window === "undefined") {
    return {
      state: "unsupported",
      permission: "unsupported",
      subscribed: false,
      serverConfigured: false,
      deviceCount: 0,
      devices: [],
      isIos: false,
      isStandalone: false,
      channelLabel: "In August only · No phone alert",
    };
  }

  let serverConfigured = false;
  let devices: PushClientStatus["devices"] = [];
  try {
    const res = await fetch("/api/push/subscribe", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      serverConfigured = Boolean(json.configured);
      devices = Array.isArray(json.devices) ? json.devices : [];
    }
  } catch {}

  if (!window.isSecureContext) {
    return {
      state: "insecure_context",
      permission: "Notification" in window ? Notification.permission : "unsupported",
      subscribed: false,
      serverConfigured,
      deviceCount: devices.length,
      devices,
      isIos: dev.isIos,
      isStandalone: dev.isStandalone,
      channelLabel: "In August only · No phone alert",
    };
  }

  if (dev.isIos && !dev.isStandalone) {
    return {
      state: "ios_install_required",
      permission: "Notification" in window ? Notification.permission : "unsupported",
      subscribed: false,
      serverConfigured,
      deviceCount: devices.length,
      devices,
      isIos: true,
      isStandalone: false,
      channelLabel: "In August only · Add to Home Screen for iPhone alerts",
    };
  }

  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return {
      state: "unsupported",
      permission: "unsupported",
      subscribed: false,
      serverConfigured,
      deviceCount: devices.length,
      devices,
      isIos: dev.isIos,
      isStandalone: dev.isStandalone,
      channelLabel: getDeviceInAppOnlyLabel({ isDesktop: dev.isDesktop, supported: false }),
    };
  }

  const permission = Notification.permission;
  if (permission === "denied") {
    return {
      state: "denied",
      permission,
      subscribed: false,
      serverConfigured,
      deviceCount: devices.length,
      devices,
      isIos: dev.isIos,
      isStandalone: dev.isStandalone,
      channelLabel: getDeviceInAppOnlyLabel({ isDesktop: dev.isDesktop, denied: true }),
    };
  }

  if (!serverConfigured) {
    return {
      state: "unconfigured",
      permission,
      subscribed: false,
      serverConfigured: false,
      deviceCount: devices.length,
      devices,
      isIos: dev.isIos,
      isStandalone: dev.isStandalone,
      channelLabel: getDeviceInAppOnlyLabel({ isDesktop: dev.isDesktop }),
    };
  }

  let subscribed = false;
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    subscribed = Boolean(sub);
  } catch {}

  return {
    state: "supported",
    permission,
    subscribed,
    serverConfigured: true,
    deviceCount: devices.length,
    devices,
    isIos: dev.isIos,
    isStandalone: dev.isStandalone,
    channelLabel: subscribed
      ? dev.isDesktop
        ? "Desktop & browser alerts active"
        : "Phone & browser push"
      : getDeviceInAppOnlyLabel({ isDesktop: dev.isDesktop }),
  };
}

/**
 * Deliberate user-triggered push enablement.
 * Never call automatically on page load — only from an explicit user click!
 */
export async function enableWebPushAlerts(): Promise<{
  ok: boolean;
  error?: string;
  status: PushClientStatus;
}> {
  const dev = detectDevicePlatform();
  if (!window.isSecureContext) {
    return {
      ok: false,
      error: "Push notifications require HTTPS (or localhost).",
      status: await getPushClientStatus(),
    };
  }
  if (dev.isIos && !dev.isStandalone) {
    return {
      ok: false,
      error: "On iPhone/iPad, tap Share → Add to Home Screen first, then open August from your Home Screen.",
      status: await getPushClientStatus(),
    };
  }
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return {
      ok: false,
      error: "This browser does not support Web Push. In-app reminders remain active.",
      status: await getPushClientStatus(),
    };
  }

  try {
    const cfgRes = await fetch("/api/push/subscribe", { cache: "no-store" });
    const cfg = cfgRes.ok ? await cfgRes.json() : null;
    if (!cfg?.configured || !cfg?.publicKey) {
      return {
        ok: false,
        error: "Web Push keys are not configured on this server yet. In-app reminders remain active.",
        status: await getPushClientStatus(),
      };
    }

    const perm = await Notification.requestPermission();
    if (perm !== "granted") {
      return {
        ok: false,
        error:
          perm === "denied"
            ? "Notifications are blocked in your browser settings. In-app reminders remain active."
            : "Notification permission was not granted.",
        status: await getPushClientStatus(),
      };
    }

    const reg = (await registerAugustServiceWorker()) || (await navigator.serviceWorker.ready);
    if (!reg) {
      return {
        ok: false,
        error: "Could not register the notification service worker.",
        status: await getPushClientStatus(),
      };
    }

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(cfg.publicKey),
      });
    }

    const saveRes = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subscription: sub.toJSON(),
        deviceLabel: dev.label,
        platform: dev.platform,
      }),
    });
    if (!saveRes.ok) {
      const body = await saveRes.json().catch(() => null);
      return {
        ok: false,
        error: body?.error || "Could not save this device's push subscription.",
        status: await getPushClientStatus(),
      };
    }

    return { ok: true, status: await getPushClientStatus() };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not enable push alerts.",
      status: await getPushClientStatus(),
    };
  }
}

/**
 * Unsubscribes this browser and revokes the server subscription + clears notifications.
 * Called on explicit disable AND automatically on sign-out / account change to prevent cross-account leaks.
 */
export async function disableWebPushAlerts(): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    reg?.active?.postMessage({ type: "AUGUST_CLEAR_NOTIFICATIONS" });
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      const endpoint = sub.endpoint;
      await fetch("/api/push/subscribe", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint }),
      }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
  } catch {}
}

export async function sendTestPushNotification(): Promise<{
  ok: boolean;
  deliveryStatus?: string;
  message: string;
}> {
  try {
    const res = await fetch("/api/push/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.ok) {
      return {
        ok: false,
        deliveryStatus: body.deliveryStatus || "failed",
        message: body.error || body.note || "Could not send a test notification.",
      };
    }
    return {
      ok: true,
      deliveryStatus: body.deliveryStatus || "accepted_by_push_service",
      message: body.note || "Accepted by push service.",
    };
  } catch {
    return { ok: false, deliveryStatus: "failed", message: "Network error sending test notification." };
  }
}
