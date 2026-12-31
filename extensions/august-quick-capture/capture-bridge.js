// Minimal bridge injected ONLY on the exact trusted /capture origin.
// Never reads note content, clipboard, DOM text, or session tokens.
(() => {
  const ALLOWED_TYPES = new Set([
    "AUGUST_CAPTURE_MINIMIZE",
    "AUGUST_CAPTURE_CLOSE",
    "AUGUST_CAPTURE_DRAFT_ACTIVE",
  ]);

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    if (event.origin !== window.location.origin) return;
    const data = event.data;
    if (!data || typeof data !== "object") return;
    if (data.source !== "august-capture-page") return;
    if (!ALLOWED_TYPES.has(data.type)) return;

    try {
      chrome.runtime.sendMessage({
        type: data.type,
        hasDraft: Boolean(data.hasDraft),
        preserveDraft: Boolean(data.preserveDraft),
      });
    } catch {
      // Extension context invalidated on reload; safe no-op
    }
  });
})();
