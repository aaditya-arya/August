import {
  CAPTURE_URL,
  POPUP_HEIGHT,
  POPUP_WIDTH,
  STORAGE_KEY_TAB_ID,
  STORAGE_KEY_WINDOW_ID,
  TARGET_ORIGIN,
} from "./config.js";

let focusEpoch = 0;
let activeDraftOpen = false;

async function getStoredRefs() {
  const data = await chrome.storage.local.get([STORAGE_KEY_WINDOW_ID, STORAGE_KEY_TAB_ID]);
  return {
    windowId: typeof data[STORAGE_KEY_WINDOW_ID] === "number" ? data[STORAGE_KEY_WINDOW_ID] : null,
    tabId: typeof data[STORAGE_KEY_TAB_ID] === "number" ? data[STORAGE_KEY_TAB_ID] : null,
  };
}

async function setStoredRefs(windowId, tabId) {
  await chrome.storage.local.set({
    [STORAGE_KEY_WINDOW_ID]: windowId,
    [STORAGE_KEY_TAB_ID]: tabId,
  });
}

async function clearStoredRefs() {
  await chrome.storage.local.remove([STORAGE_KEY_WINDOW_ID, STORAGE_KEY_TAB_ID]);
}

function isTrustedCaptureUrl(rawUrl) {
  if (typeof rawUrl !== "string") return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.origin === TARGET_ORIGIN && parsed.pathname.startsWith("/capture");
  } catch {
    return false;
  }
}

async function findExistingCapturePopup() {
  const { windowId, tabId } = await getStoredRefs();

  // 1. Check stored window/tab first (handle stale IDs cleanly)
  if (windowId !== null) {
    try {
      const win = await chrome.windows.get(windowId, { populate: true });
      const matchingTab = (win.tabs || []).find(
        (t) => (tabId !== null && t.id === tabId) || isTrustedCaptureUrl(t.url || t.pendingUrl),
      );
      if (win && win.type === "popup" && matchingTab) {
        return { window: win, tab: matchingTab };
      }
    } catch {
      // Stale window ID after close or browser restart
    }
  }

  // 2. Fallback scan of open popup windows (covers service worker suspension / restart)
  const allWindows = await chrome.windows.getAll({ populate: true, windowTypes: ["popup"] });
  for (const win of allWindows) {
    const matchingTab = (win.tabs || []).find((t) => isTrustedCaptureUrl(t.url || t.pendingUrl));
    if (matchingTab && typeof win.id === "number" && typeof matchingTab.id === "number") {
      await setStoredRefs(win.id, matchingTab.id);
      return { window: win, tab: matchingTab };
    }
  }

  await clearStoredRefs();
  return null;
}

async function openOrFocusCaptureWindow() {
  focusEpoch += 1;
  const existing = await findExistingCapturePopup();

  if (existing && typeof existing.window.id === "number") {
    // Restore minimized window and bring to front without reloading (protects unsent drafts!)
    const updateOpts = { focused: true };
    if (existing.window.state === "minimized") {
      updateOpts.state = "normal";
    }
    await chrome.windows.update(existing.window.id, updateOpts);
    if (typeof existing.tab.id === "number") {
      await chrome.tabs.update(existing.tab.id, { active: true });
    }
    return;
  }

  // Compute centered position on current display when available
  let left;
  let top;
  try {
    const lastFocused = await chrome.windows.getLastFocused();
    if (
      typeof lastFocused.left === "number" &&
      typeof lastFocused.top === "number" &&
      typeof lastFocused.width === "number" &&
      typeof lastFocused.height === "number"
    ) {
      left = Math.max(0, Math.round(lastFocused.left + (lastFocused.width - POPUP_WIDTH) / 2));
      top = Math.max(0, Math.round(lastFocused.top + (lastFocused.height - POPUP_HEIGHT) / 3));
    }
  } catch {
    // Default OS placement is fine when no lastFocused Chrome window exists
  }

  const created = await chrome.windows.create({
    url: CAPTURE_URL,
    type: "popup",
    width: POPUP_WIDTH,
    height: POPUP_HEIGHT,
    left,
    top,
    focused: true,
  });

  const createdTabId = created?.tabs?.[0]?.id;
  if (typeof created?.id === "number" && typeof createdTabId === "number") {
    await setStoredRefs(created.id, createdTabId);
  }
}

chrome.commands.onCommand.addListener((command) => {
  if (command === "quick-capture") {
    void openOrFocusCaptureWindow();
  }
});

chrome.action.onClicked.addListener(() => {
  void openOrFocusCaptureWindow();
});

chrome.windows.onRemoved.addListener((removedId) => {
  void getStoredRefs().then(({ windowId }) => {
    if (windowId === removedId) {
      activeDraftOpen = false;
      void clearStoredRefs();
    }
  });
});

// Strict origin, window, tab, and message-type validated lifecycle bridge
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== "object") return false;
  const senderUrl = sender.url || sender.tab?.url || "";
  if (!isTrustedCaptureUrl(senderUrl)) return false;

  const senderWindowId = sender.tab?.windowId;
  const senderTabId = sender.tab?.id;
  if (typeof senderWindowId !== "number" || typeof senderTabId !== "number") return false;

  const type = message.type;
  if (
    type !== "AUGUST_CAPTURE_MINIMIZE" &&
    type !== "AUGUST_CAPTURE_CLOSE" &&
    type !== "AUGUST_CAPTURE_DRAFT_ACTIVE"
  ) {
    return false;
  }

  const capturedEpoch = focusEpoch;

  void (async () => {
    const refs = await getStoredRefs();
    if (refs.windowId !== senderWindowId || refs.tabId !== senderTabId) {
      sendResponse({ ok: false, reason: "unmatched_window" });
      return;
    }

    if (type === "AUGUST_CAPTURE_DRAFT_ACTIVE") {
      activeDraftOpen = Boolean(message.hasDraft);
      sendResponse({ ok: true });
      return;
    }

    // Never hide or close if user refocused the window or started typing a fresh draft
    if (capturedEpoch !== focusEpoch) {
      sendResponse({ ok: false, reason: "stale_epoch" });
      return;
    }
    if (type === "AUGUST_CAPTURE_CLOSE" && (activeDraftOpen || message.hasDraft)) {
      sendResponse({ ok: false, reason: "draft_active" });
      return;
    }

    try {
      if (type === "AUGUST_CAPTURE_MINIMIZE") {
        await chrome.windows.update(senderWindowId, { state: "minimized", focused: false });
      } else if (type === "AUGUST_CAPTURE_CLOSE") {
        // Only close if still minimized (sync finished in background without user reopening)
        const win = await chrome.windows.get(senderWindowId);
        if (win.state === "minimized" && !activeDraftOpen) {
          await chrome.windows.remove(senderWindowId);
          await clearStoredRefs();
        }
      }
      sendResponse({ ok: true });
    } catch {
      sendResponse({ ok: false, reason: "window_gone" });
    }
  })();

  return true;
});
