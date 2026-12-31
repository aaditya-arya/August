"use client";

import type { OrganizationStatus, OrganizedCaptureUpdate } from "@august/shared";

export type OutboxEntryStatus =
  | "pending_upload"
  | "waiting_connection"
  | "auth_expired"
  | "organizing"
  | "organize_failed"
  | "synced";

export type OutboxAttachment = {
  name: string;
  mimeType: string;
  sizeBytes: number;
  textContent: string;
};

export type CaptureOutboxEntry = {
  clientId: string;
  origin: string;
  accountId: string;
  content: string;
  capturedAt: string;
  timezone: string;
  skipAi: boolean;
  hideFromHome: boolean;
  excludeFromDiscovery: boolean;
  sourceSurface: "compact" | "home" | "floating" | "journal";
  contextPromptId?: string | null;
  attachment?: OutboxAttachment | null;
  status: OutboxEntryStatus;
  noteId?: string | null;
  organizationStatus?: OrganizationStatus;
  organizedUpdates?: OrganizedCaptureUpdate[];
  taskTitles?: string[];
  eventTitles?: string[];
  error?: string | null;
  retryCount: number;
  nextRetryAt: number | null;
  updatedAt: string;
  undone?: boolean;
};

export type EnqueueCaptureInput = {
  accountId: string;
  content: string;
  timezone: string;
  capturedAt?: string;
  skipAi?: boolean;
  hideFromHome?: boolean;
  excludeFromDiscovery?: boolean;
  sourceSurface?: "compact" | "home" | "floating" | "journal";
  contextPromptId?: string | null;
  attachment?: OutboxAttachment | null;
};

export type EnqueueResult =
  | {
      ok: true;
      entry: CaptureOutboxEntry;
      commitMs: number;
    }
  | {
      ok: false;
      storageFailed: true;
      error: string;
      commitMs: number;
    };

const DB_NAME = "august_capture_outbox_v1";
const DB_VERSION = 1;
const STORE_NAME = "entries";
const CHANNEL_NAME = "august-capture-outbox";
const STORAGE_PING_KEY = "august-outbox-ping";
const SYNC_TAG = "august-capture-outbox";
const BACKOFF_MS = [2_000, 5_000, 15_000, 30_000, 60_000, 120_000];
const SYNCED_RETENTION_MS = 10 * 60_000;

let dbPromise: Promise<IDBDatabase> | null = null;
const listeners = new Set<() => void>();
const inFlightClientIds = new Set<string>();
const undoneClientIds = new Set<string>();
const pollTimers = new Map<string, number>();
let drainRunning = false;
let drainQueued = false;
let retryTimer: number | null = null;
let channel: BroadcastChannel | null = null;
let lifecycleBound = false;

function currentOrigin(): string {
  return typeof window !== "undefined" ? window.location.origin : "";
}

export function generateCaptureClientId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `cap-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function openOutboxDb(): Promise<IDBDatabase> {
  if (typeof window === "undefined" || typeof indexedDB === "undefined") {
    return Promise.reject(new Error("Local device storage is unavailable in this browser."));
  }
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: "clientId" });
          store.createIndex("by_account", "accountId", { unique: false });
          store.createIndex("by_account_captured", ["accountId", "capturedAt"], { unique: false });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => {
          dbPromise = null;
        };
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        dbPromise = null;
        reject(req.error || new Error("Could not open local capture storage."));
      };
      req.onblocked = () => {
        dbPromise = null;
        reject(new Error("Local capture storage is busy in another tab."));
      };
    } catch (err) {
      dbPromise = null;
      reject(err instanceof Error ? err : new Error("Local capture storage failed to initialize."));
    }
  });
  return dbPromise;
}

function notifyOutboxChanged(broadcast = true) {
  for (const fn of listeners) {
    try {
      fn();
    } catch {}
  }
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event("august-outbox-changed"));
  if (!broadcast) return;
  try {
    if (!channel && typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (ev) => {
        if (ev.data?.type === "OUTBOX_UPDATED") {
          notifyOutboxChanged(false);
        } else if (ev.data?.type === "OUTBOX_SYNCED") {
          notifyOutboxChanged(false);
          window.dispatchEvent(new Event("universe-updated"));
          window.dispatchEvent(new Event("august-ledger-changed"));
        } else if (ev.data?.type === "OUTBOX_UNDONE" && typeof ev.data.clientId === "string") {
          undoneClientIds.add(ev.data.clientId);
          notifyOutboxChanged(false);
        }
      };
    }
    channel?.postMessage({ type: "OUTBOX_UPDATED", at: Date.now() });
  } catch {}
  try {
    localStorage.setItem(STORAGE_PING_KEY, String(Date.now()));
  } catch {}
}

function broadcastSyncedEvent() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event("universe-updated"));
  window.dispatchEvent(new Event("august-ledger-changed"));
  try {
    channel?.postMessage({ type: "OUTBOX_SYNCED", at: Date.now() });
  } catch {}
}

export function subscribeOutbox(listener: () => void): () => void {
  ensureLifecycleListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("Local storage transaction failed."));
    tx.onabort = () => reject(tx.error || new Error("Local storage transaction aborted."));
  });
}

function reqResult<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Local storage read failed."));
  });
}

export async function listOutboxEntries(accountId: string): Promise<CaptureOutboxEntry[]> {
  if (!accountId) return [];
  try {
    const db = await openOutboxDb();
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const idx = store.index("by_account");
    const all = await reqResult<CaptureOutboxEntry[]>(idx.getAll(IDBKeyRange.only(accountId)));
    const origin = currentOrigin();
    return (all || [])
      .filter((e) => e.origin === origin && !e.undone)
      .sort((a, b) => a.capturedAt.localeCompare(b.capturedAt));
  } catch {
    return [];
  }
}

export async function getOutboxEntry(clientId: string): Promise<CaptureOutboxEntry | null> {
  if (!clientId) return null;
  try {
    const db = await openOutboxDb();
    const tx = db.transaction(STORE_NAME, "readonly");
    const entry = await reqResult<CaptureOutboxEntry | undefined>(tx.objectStore(STORE_NAME).get(clientId));
    if (!entry || entry.origin !== currentOrigin()) return null;
    return entry;
  } catch {
    return null;
  }
}

export async function getUnsyncedCountForAccount(accountId: string): Promise<number> {
  const entries = await listOutboxEntries(accountId);
  return entries.filter(
    (e) =>
      e.status === "pending_upload" ||
      e.status === "waiting_connection" ||
      e.status === "auth_expired",
  ).length;
}

export async function getPendingOrOrganizingEntries(accountId: string): Promise<CaptureOutboxEntry[]> {
  const entries = await listOutboxEntries(accountId);
  return entries.filter((e) => e.status !== "synced");
}

async function putOutboxEntry(entry: CaptureOutboxEntry): Promise<void> {
  const db = await openOutboxDb();
  const tx = db.transaction(STORE_NAME, "readwrite");
  tx.objectStore(STORE_NAME).put(entry);
  await txDone(tx);
}

export async function deleteOutboxEntry(clientId: string): Promise<void> {
  try {
    const db = await openOutboxDb();
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(clientId);
    await txDone(tx);
    notifyOutboxChanged();
  } catch {}
}

export async function discardUnsyncedForAccount(accountId: string): Promise<void> {
  const entries = await listOutboxEntries(accountId);
  try {
    const db = await openOutboxDb();
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    for (const e of entries) {
      if (e.status !== "synced") {
        undoneClientIds.add(e.clientId);
        store.delete(e.clientId);
      }
    }
    await txDone(tx);
    notifyOutboxChanged();
  } catch {}
}

export async function markOutboxUndone(clientId: string): Promise<void> {
  undoneClientIds.add(clientId);
  const timer = pollTimers.get(clientId);
  if (timer) {
    window.clearTimeout(timer);
    pollTimers.delete(clientId);
  }
  await deleteOutboxEntry(clientId);
  try {
    channel?.postMessage({ type: "OUTBOX_UNDONE", clientId });
  } catch {}
}

/**
 * Atomically commits a new capture into account-scoped IndexedDB BEFORE any network call.
 * Returns commit latency in ms. Never clears or acknowledges an entry if IndexedDB fails.
 */
export async function enqueueCapture(input: EnqueueCaptureInput): Promise<EnqueueResult> {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const trimmed = input.content.trim();
  if (!trimmed) {
    return {
      ok: false,
      storageFailed: true,
      error: "Nothing to save.",
      commitMs: 0,
    };
  }

  // Never acknowledge an attachment whose text bytes are missing or unreadable
  if (input.attachment && typeof input.attachment.textContent !== "string") {
    return {
      ok: false,
      storageFailed: true,
      error: "Attachment bytes could not be read before saving.",
      commitMs: (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0,
    };
  }

  const nowIso = new Date().toISOString();
  const capturedAt = input.capturedAt && Number.isFinite(Date.parse(input.capturedAt))
    ? new Date(input.capturedAt).toISOString()
    : nowIso;

  const entry: CaptureOutboxEntry = {
    clientId: generateCaptureClientId(),
    origin: currentOrigin(),
    accountId: input.accountId,
    content: trimmed,
    capturedAt,
    timezone: input.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    skipAi: Boolean(input.skipAi),
    hideFromHome: Boolean(input.hideFromHome),
    excludeFromDiscovery: Boolean(input.excludeFromDiscovery),
    sourceSurface: input.sourceSurface || "home",
    contextPromptId: input.contextPromptId ?? null,
    attachment: input.attachment ?? null,
    status: "pending_upload",
    noteId: null,
    error: null,
    retryCount: 0,
    nextRetryAt: null,
    updatedAt: nowIso,
  };

  try {
    await putOutboxEntry(entry);
    const commitMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
    notifyOutboxChanged();
    void registerBackgroundSync();
    return { ok: true, entry, commitMs };
  } catch (err) {
    const commitMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
    return {
      ok: false,
      storageFailed: true,
      error: err instanceof Error ? err.message : "Could not save locally on this device.",
      commitMs,
    };
  }
}

async function registerBackgroundSync(): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const syncManager = (reg as ServiceWorkerRegistration & { sync?: { register: (tag: string) => Promise<void> } }).sync;
    if (syncManager && typeof syncManager.register === "function") {
      await syncManager.register(SYNC_TAG);
    }
  } catch {
    // Background Sync unsupported or denied; foreground/reconnect drain covers recovery.
  }
}

async function withCrossTabDrainLock<T>(accountId: string, fn: () => Promise<T>): Promise<T | null> {
  if (typeof navigator !== "undefined" && "locks" in navigator && typeof navigator.locks?.request === "function") {
    return navigator.locks.request(`august-outbox-drain:${accountId}`, async () => fn());
  }
  return fn();
}

function scheduleNextRetry(accountId: string, delayMs: number) {
  if (typeof window === "undefined") return;
  if (retryTimer) window.clearTimeout(retryTimer);
  retryTimer = window.setTimeout(() => {
    retryTimer = null;
    void drainOutbox(accountId);
  }, Math.max(1_000, delayMs));
}

function pollOrganizationStatus(accountId: string, clientId: string, noteId: string, attempt = 0) {
  if (typeof window === "undefined") return;
  if (undoneClientIds.has(clientId)) return;
  const existing = pollTimers.get(clientId);
  if (existing) window.clearTimeout(existing);

  const delayMs = attempt === 0 ? 1_200 : attempt < 4 ? 2_500 : 5_000;
  const timer = window.setTimeout(async () => {
    pollTimers.delete(clientId);
    if (undoneClientIds.has(clientId)) return;
    const current = await getOutboxEntry(clientId);
    if (!current || current.accountId !== accountId || current.status === "synced" || current.undone) return;

    try {
      const res = await fetch(`/api/notes?statusFor=${encodeURIComponent(noteId)}`, {
        cache: "no-store",
      });
      if (res.status === 401 || res.status === 403) return;
      if (res.ok) {
        const json = await res.json();
        if (undoneClientIds.has(clientId)) return;
        const status: OrganizationStatus = json.organizationStatus || "saved_pending_ai";
        if (status === "organized" || status === "saved_no_ai") {
          const updated: CaptureOutboxEntry = {
            ...current,
            status: "synced",
            noteId,
            organizationStatus: status,
            organizedUpdates: Array.isArray(json.organizedUpdates) ? json.organizedUpdates : [],
            taskTitles: Array.isArray(json.taskTitles) ? json.taskTitles : [],
            eventTitles: Array.isArray(json.eventTitles) ? json.eventTitles : [],
            error: null,
            attachment: null,
            updatedAt: new Date().toISOString(),
          };
          await putOutboxEntry(updated);
          notifyOutboxChanged();
          broadcastSyncedEvent();
          return;
        }
        if (json.failed === true) {
          const failedEntry: CaptureOutboxEntry = {
            ...current,
            status: "organize_failed",
            noteId,
            organizationStatus: "saved_pending_ai",
            error: typeof json.error === "string" ? json.error : "Organization paused — retry anytime.",
            updatedAt: new Date().toISOString(),
          };
          await putOutboxEntry(failedEntry);
          notifyOutboxChanged();
          return;
        }
      }
    } catch {
      // Transient poll failure; keep retrying quietly while bounded
    }

    if (attempt < 14) {
      pollOrganizationStatus(accountId, clientId, noteId, attempt + 1);
    }
  }, delayMs);

  pollTimers.set(clientId, timer);
}

/**
 * Drains queued outbox entries for the active authenticated account in strict capture order.
 * Never trusts navigator.onLine as proof of connectivity — verifies actual HTTP outcomes.
 */
export async function drainOutbox(
  accountId: string,
  options?: { forceRetry?: boolean },
): Promise<{ uploaded: number; remaining: number; authExpired: boolean }> {
  if (!accountId || typeof window === "undefined") {
    return { uploaded: 0, remaining: 0, authExpired: false };
  }
  if (drainRunning) {
    drainQueued = true;
    return { uploaded: 0, remaining: await getUnsyncedCountForAccount(accountId), authExpired: false };
  }
  drainRunning = true;

  let uploaded = 0;
  let authExpired = false;

  try {
    await withCrossTabDrainLock(accountId, async () => {
      const entries = await listOutboxEntries(accountId);
      const nowMs = Date.now();

      // Prune stale acknowledged entries to respect browser storage quotas
      for (const e of entries) {
        if (e.status === "synced" && nowMs - Date.parse(e.updatedAt) > SYNCED_RETENTION_MS) {
          await deleteOutboxEntry(e.clientId);
        }
      }

      const pendingUploads = entries.filter(
        (e) =>
          (e.status === "pending_upload" ||
            e.status === "waiting_connection" ||
            (options?.forceRetry && e.status === "auth_expired")) &&
          !e.undone &&
          !undoneClientIds.has(e.clientId),
      );

      for (const item of pendingUploads) {
        if (undoneClientIds.has(item.clientId) || inFlightClientIds.has(item.clientId)) continue;
        if (!options?.forceRetry && item.nextRetryAt && item.nextRetryAt > Date.now()) {
          scheduleNextRetry(accountId, item.nextRetryAt - Date.now());
          break; // Preserve strict capture ordering for dependent updates!
        }

        inFlightClientIds.add(item.clientId);
        try {
          if (item.status !== "pending_upload") {
            await putOutboxEntry({
              ...item,
              status: "pending_upload",
              error: null,
              updatedAt: new Date().toISOString(),
            });
            notifyOutboxChanged();
          }

          const res = await fetch("/api/notes", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Idempotency-Key": item.clientId,
            },
            body: JSON.stringify({
              content: item.content,
              clientId: item.clientId,
              currentTime: item.capturedAt,
              capturedAt: item.capturedAt,
              timezone: item.timezone,
              skipAi: item.skipAi,
              hideFromHome: item.hideFromHome,
              excludeFromDiscovery: item.excludeFromDiscovery,
              preserveOnAiFailure: true,
              fastAck: true,
              quickCapture: !item.skipAi,
            }),
          });

          if (undoneClientIds.has(item.clientId)) {
            if (res.ok) {
              const json = await res.json().catch(() => null);
              if (json?.noteId) {
                await fetch(`/api/notes?id=${encodeURIComponent(json.noteId)}`, { method: "DELETE" }).catch(() => {});
              }
            }
            continue;
          }

          if (res.status === 401 || res.status === 403) {
            authExpired = true;
            await putOutboxEntry({
              ...item,
              status: "auth_expired",
              error: "Sign in to sync saved notes.",
              updatedAt: new Date().toISOString(),
            });
            notifyOutboxChanged();
            break; // Stop draining until user re-authenticates
          }

          if (!res.ok) {
            const errJson = await res.json().catch(() => null);
            const nextRetryCount = item.retryCount + 1;
            const backoff = BACKOFF_MS[Math.min(nextRetryCount - 1, BACKOFF_MS.length - 1)];
            await putOutboxEntry({
              ...item,
              status: "waiting_connection",
              retryCount: nextRetryCount,
              nextRetryAt: Date.now() + backoff,
              error: errJson?.error || "Waiting for connection to sync.",
              updatedAt: new Date().toISOString(),
            });
            notifyOutboxChanged();
            scheduleNextRetry(accountId, backoff);
            break; // Preserve capture order
          }

          const json = await res.json();
          const noteId =
            typeof json.noteId === "string"
              ? json.noteId
              : typeof json.note?.id === "string"
                ? json.note.id
                : null;
          const orgStatus: OrganizationStatus =
            json.organizationStatus === "saved_no_ai" || json.organizationStatus === "organized"
              ? json.organizationStatus
              : "saved_pending_ai";
          const organizedUpdates: OrganizedCaptureUpdate[] = Array.isArray(json.organizedUpdates)
            ? json.organizedUpdates
            : [];
          const tasks = Array.isArray(json.tasks) ? json.tasks : [];
          const events = Array.isArray(json.events) ? json.events : [];

          const isComplete = orgStatus === "organized" || orgStatus === "saved_no_ai";
          const updated: CaptureOutboxEntry = {
            ...item,
            status: isComplete ? "synced" : "organizing",
            noteId,
            organizationStatus: orgStatus,
            organizedUpdates,
            taskTitles: tasks.map((t: { title: string }) => t.title).slice(0, 3),
            eventTitles: events.map((ev: { title: string }) => ev.title).slice(0, 2),
            error: null,
            retryCount: 0,
            nextRetryAt: null,
            attachment: null, // Safe cleanup of acknowledged payload bytes
            updatedAt: new Date().toISOString(),
          };
          await putOutboxEntry(updated);
          uploaded += 1;
          notifyOutboxChanged();
          broadcastSyncedEvent();

          if (!isComplete && noteId) {
            pollOrganizationStatus(accountId, item.clientId, noteId, 0);
          }
        } catch {
          const nextRetryCount = item.retryCount + 1;
          const backoff = BACKOFF_MS[Math.min(nextRetryCount - 1, BACKOFF_MS.length - 1)];
          await putOutboxEntry({
            ...item,
            status: "waiting_connection",
            retryCount: nextRetryCount,
            nextRetryAt: Date.now() + backoff,
            error: "Waiting for connection.",
            updatedAt: new Date().toISOString(),
          });
          notifyOutboxChanged();
          scheduleNextRetry(accountId, backoff);
          break; // Preserve capture order
        } finally {
          inFlightClientIds.delete(item.clientId);
        }
      }
    });
  } finally {
    drainRunning = false;
    if (drainQueued) {
      drainQueued = false;
      void drainOutbox(accountId);
    }
  }

  return {
    uploaded,
    remaining: await getUnsyncedCountForAccount(accountId),
    authExpired,
  };
}

let activeAccountForLifecycle: string | null = null;

export function bindOutboxAccount(accountId: string | null) {
  activeAccountForLifecycle = accountId;
  ensureLifecycleListeners();
  if (accountId) {
    // Reopening the app or signing in should immediately attempt queued items without waiting out an old offline backoff!
    void drainOutbox(accountId, { forceRetry: true });
  }
}

function ensureLifecycleListeners() {
  if (lifecycleBound || typeof window === "undefined") return;
  lifecycleBound = true;

  const tryDrain = (forceRetry = false) => {
    if (activeAccountForLifecycle) {
      void drainOutbox(activeAccountForLifecycle, { forceRetry });
    }
  };

  window.addEventListener("online", () => tryDrain(true));
  window.addEventListener("focus", () => tryDrain(false));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") tryDrain(false);
  });
  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE_PING_KEY) {
      notifyOutboxChanged(false);
    }
  });
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("message", (event) => {
      if (event.data?.type === "AUGUST_OUTBOX_DRAIN_REQUEST") {
        tryDrain(true);
      }
    });
  }
}

export function formatOutboxStatusCopy(entry: CaptureOutboxEntry): string {
  switch (entry.status) {
    case "pending_upload":
      return "Saved on this device · Syncing";
    case "waiting_connection":
      return "Saved on this device · Waiting for connection";
    case "auth_expired":
      return "Saved on this device · Sign in to sync";
    case "organizing":
      return "Saved to August · Organizing";
    case "organize_failed":
      return "Saved to August · Retry organizing";
    case "synced":
      return entry.organizationStatus === "saved_no_ai"
        ? "Saved without AI"
        : "Saved to August";
  }
}
