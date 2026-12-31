// Build-scoped trusted target origin.
// Keep local development and production builds strictly separate — never accept arbitrary URLs.
export const TARGET_ORIGIN = "http://localhost:3000";
export const CAPTURE_URL = `${TARGET_ORIGIN}/capture`;
export const POPUP_WIDTH = 560;
export const POPUP_HEIGHT = 278;
export const STORAGE_KEY_WINDOW_ID = "august_capture_window_id";
export const STORAGE_KEY_TAB_ID = "august_capture_tab_id";
