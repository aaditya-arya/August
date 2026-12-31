# August Quick Capture — Chrome MV3 Launcher (Windows 11)

A minimal, zero-data Chrome Manifest V3 launcher that opens or focuses August's compact `/capture` window (`~540 × 230`) from any Windows app (such as VS Code) with **Ctrl+Shift+8**.

- **Permissions:** `windows`, `tabs`, `storage` only. No access to other websites, clipboard, cookies, history, note contents, or auth tokens.
- **Target Origin (Local Dev Build):** Locked to `http://localhost:3000/capture` in `config.js` and `manifest.json`. (For a production build, point `TARGET_ORIGIN` and `content_scripts[0].matches` to your production HTTPS origin in a separate build.)
- **Important Chrome Limitation:** Chrome extension global shortcuts require Chrome to be running (open or in the background). They **cannot** run after Chrome has completely exited — use the fallback Windows shortcut below for launches when Chrome is closed.

---

## One-Time Setup on Windows 11 (takes ~30 seconds)

1. Start August locally (`npm run start -- -p 3000`) and sign in once at `http://localhost:3000`.
2. In Chrome (or an isolated Chrome test profile), open `chrome://extensions`.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select this folder:
   `extensions/august-quick-capture`
5. Open `chrome://extensions/shortcuts` and find **August Quick Capture (Local Dev)**.
6. Verify **Open or focus August Quick Capture** is bound to `Ctrl+Shift+8` and change its scope dropdown from **In Chrome** to **Global**.
   - **If the shortcut shows "Not set" or conflicts with another extension/app:** Click the pencil icon, press a non-conflicting chord (e.g. `Ctrl+Shift+8` or `Alt+Shift+8`), and set scope to **Global**.
   - **To change or disable the shortcut later:** Reopen `chrome://extensions/shortcuts`, click the pencil icon to rebind, or click the `×` clear button to disable it (the toolbar icon click still works anytime).

## Keyboard Controls Inside the Capture Window

- **Enter** — Commit locally immediately, briefly show *"Saved on this device"*, minimize the window to return focus to your editor, and close automatically once synced.
- **Shift+Enter** — Insert a line break.
- **Ctrl+Enter** — Also sends.
- **Escape** — Minimize the window while preserving your unfinished draft.

## Fallback Windows Shortcut (works even when Chrome is completely closed)

Run from the repository root in PowerShell to create a per-user Windows shortcut (Desktop + Start Menu) that opens `http://localhost:3000/capture` in app-window mode using your chosen Chrome profile:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/create-windows-capture-shortcut.ps1 -ProfileDirectory "Default" -Hotkey "CTRL+ALT+8"
```

You can also right-click the created **August Quick Capture** shortcut and click **Pin to taskbar** for 1-click or `Win+<number>` launch anytime, even after Chrome exits.
