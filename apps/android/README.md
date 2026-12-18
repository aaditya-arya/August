# August: native Android

The native client uses Kotlin, Jetpack Compose, Material 3, coroutines, and OkHttp. It produces a standalone Android APK. The Next.js backend handles AI processing and database access.

## Build and install

Open **this directory** in Android Studio and let Gradle sync. Install Android SDK Platform 36 and Build Tools 35.0.0 if Studio requests them. The build uses JDK 17, Gradle 8.13, Android Gradle Plugin 8.13.2, Kotlin 2.2.21, and a pinned Compose BOM. Minimum device version: Android 8.0 / API 26.

From this directory on Windows:

```powershell
# Set ANDROID_HOME to your SDK if Android Studio has not created local.properties.
$env:ANDROID_HOME = "$env:LOCALAPPDATA/Android/Sdk"
.\gradlew.bat :app:assembleDebug :app:testDebugUnitTest :app:lintDebug
```

On macOS/Linux, use `sh ./gradlew` with the same task names. The wrapper downloads Gradle and verifies its distribution checksum. The checked-in wrapper JAR matches Gradle's published 8.13 wrapper checksum.

The installable development APK is `app/build/outputs/apk/debug/app-debug.apk`. With an authorized USB-debugging device connected, run `:app:installDebug`, or choose Run in Android Studio. Release builds require your own signing configuration before distribution; no signing key is committed.

## Website download

The website includes **Download for Android** on the public sign-in screen and in its navigation. The [published preview APK](https://august-topaz.vercel.app/downloads/august-android-preview.apk) is available without signing in. The [release manifest](https://august-topaz.vercel.app/downloads/android-release.json) records its version, byte count, and SHA-256. **App updates** is available in Settings and on the welcome screen. It checks the public manifest, downloads with Android DownloadManager, resumes tracked downloads after reopening the app, and checks the file's size, hash, package, version, and installed signing certificate before offering Android's installer. Android may first ask the person to allow installations from August. Installation still requires the system confirmation.

After a new debug build, run `npm run package:android` from the repository root. This verifies that the version advances and that the APK's signing certificate matches the existing download before copying it into `public/downloads` and regenerating the release metadata. A mismatch leaves both published files unchanged. Commit both files so the web host can serve the installer without needing an Android SDK during deployment. The website labels this as a development preview, installed as August Dev; it is not a Play Store release.

To use a persistent signing keystore, either set `AUGUST_KEYSTORE` (with optional `AUGUST_STORE_PASSWORD`, `AUGUST_KEY_ALIAS`, and `AUGUST_KEY_PASSWORD` overriding the standard debug values `android`, `androiddebugkey`, and the store password) or configure the gitignored `apps/android/keystore.properties` (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`). Keep the keystore file and credentials outside version control. Creating a new key requires a one-time uninstall and reinstall before in-place updates can continue with that key.

The debug app is labelled **August Dev**, with application ID `app.august.nativejournal.debug`. The release application ID is `app.august.nativejournal`.

## Connect your existing journal

On first launch, **Continue with Google** connects to the public website automatically. For local development or a custom backend, choose **Use a different server**. The LAN command `npm run dev:lan` prints addresses you can enter on your phone:

| Where the backend runs | Native server address |
| --- | --- |
| Development PC, Android emulator | `http://10.0.2.2:3000` |
| Development PC, physical phone on the same Wi-Fi | `http://YOUR_PC_LAN_IP:3000` |
| Public August deployment | `https://august-topaz.vercel.app` |

HTTP is enabled only in debug builds. Release builds require HTTPS. A physical phone needs a reachable development server and firewall permission. The app downloads only public auth configuration from `/api/auth/config`; never copy root `.env.local`, Gemini credentials, Google client secrets, or Supabase admin credentials into this Android project.

There is no prefilled emulator address. `10.0.2.2` works only inside Android Emulator; `0.0.0.0` is a listening address and is rejected as a destination. A successful server check is displayed separately from Google provider availability. Connection checks time out after 15 seconds; AI saves retain the longer processing timeout.

If the phone's browser cannot open the PC's LAN address, open **Administrator PowerShell** in the repository root and run `.\scripts\allow-phone-dev.ps1`. This creates one Node.js/TCP-3000 inbound rule restricted to the local subnet, including when Windows classifies the Wi-Fi network as Public. It does not disable the firewall. Use `-Remove` to remove the rule later. Guest Wi-Fi/client isolation or VPN routing can also block device-to-device traffic; switch both devices to a network that permits it.

Complete [the account setup](../../AUTH_SETUP.md) for the shared Supabase project. Under Supabase **Authentication → URL Configuration → Redirect URLs**, add:

```text
augustnative://auth/callback?native_state=*
```

This pattern permits the per-attempt state query on one callback path. The native activity accepts only the `augustnative` scheme, `auth` host, and `/callback` path; application validation also checks the unpredictable state, attempt lifetime, and PKCE verifier.

Google's authorized redirect URI remains the **Supabase** callback shown in its Google provider settings. Do not put the custom native scheme into Google's web-client redirect settings. Google Calendar authorization remains a separate web feature.

## Features

- Material 3 navigation, edge-to-edge layout, light/dark/system appearance, and native text input.
- Google sign-in through the system browser/Custom Tabs with Supabase PKCE and token refresh.
- Account-scoped drafts saved on the device while typing. Leaving the editor, backgrounding the app, or pressing Save moment moves the writing into an encrypted upload queue, with a stable retry identity per entry.
- Searchable journal with category filters, expandable entries, and Android share-out.
- Seven-day, thirty-day, and all-time reviews. Saved moments appear first while Gemini prepares the source-backed reflection.
- A journal dashboard with a single writing action and a save summary showing tasks, reminders, and events recognized from the note. Gemini runs on the backend and its results are validated and stored before the summary appears.
- A Tasks tab with a Reminders filter, a task board, a full month Calendar and selected-day agenda, and a swipeable Focus deck. You can edit deadlines, check off tasks, and undo completion. Completions sync to the website and reviews.
- The resizable **August Tasks** widget has a **+** to open a separate quick-add window over the launcher, checkboxes to complete tasks, and a refresh action. Saving closes quick add without navigating to the journal. The same account cache updates the app and widget.
- With notifications allowed, a dated reminder alerts at its requested time. Open tasks get alerts one day and one hour before the deadline where possible, or at the deadline if neither earlier time is available. WorkManager persists reminders and periodically refreshes tasks while connected. Android battery restrictions can delay delivery.
- A bounded force-directed connections canvas with pinch zoom, pan, selection, category filters, and an accessible list. At most 120 nodes are drawn at once.
- Incoming plain-text Android shares that the user can append to their draft before saving.
- AES-GCM encryption using an Android Keystore key and atomic file replacement for sessions, drafts, and a cache of the latest 200 loaded moments. Device data is excluded from backup.
- An explicitly labelled sample journal for exploring the interface without credentials. Sample entries are never sent to the backend.

Cached moments and widget tasks can be read offline while the local account session is retained. Writing can be queued offline; connected foreground and background uploads share one serialized uploader. Failed uploads retain their exact content and retry identity across restarts. The journal shows queued writing and Retry sync. A new draft is kept separately from entries being uploaded. Extraction into Tasks/Review, widget completion, new AI reviews, graphs, and authentication need connectivity. A widget completion that cannot reach the server leaves the task open. Draft persistence is debounced by 300 ms. Sign-out clears sessions and cached entries while retaining encrypted drafts and queued writing scoped to their account; only signing back into that account on the same server resumes those uploads.

Detailed financial/goal-plan editing, Calendar authorization/session handoff, and biometric locking remain follow-up work. Task sync, deadline notifications, and offline note-upload retries are available.

## Verification

JVM tests cover URL validation, PKCE and callback validation, retry identity, account scoping, graph layout, failed-save recovery, token refresh, server changes, and sign-out. Run `:app:testDebugUnitTest` and `:app:lintDebug` before changes are distributed.

With a device connected, run `:app:connectedDebugAndroidTest` for the preview navigation/editor smoke test. Live validation still requires signing in on a device, saving a moment, restarting the app, checking draft recovery, sharing text into it, and comparing two accounts against a properly configured backend. An APK build or JVM test does not establish that live Google OAuth has been configured.

`TasksIntegrationTest` uses a synthetic on-device HTTP backend to exercise authenticated task loading, completion/Undo, widget check actions, and notification deduplication/cancellation. Run it on a disposable emulator; it skips an existing signed-in account. JVM tests cover reminder times, overdue/undated exclusion, account boundaries, failed completions, and stale task reads. `node tests/live-tasks.cjs` after compiling test sources checks real Gemini work-intent extraction without database writes.

`TasksIntegrationTest` also checks autosaving when leaving or backgrounding the editor. JVM outbox tests cover failure/restart recovery, concurrent uploads, account isolation, and preserving a new draft. `node tests/live-task-boundaries.cjs` checks real Gemini splitting of English, numbered, and Hinglish action lists, separate deadlines, and object lists without database writes.

`AppUpdateIntegrationTest` needs a disposable emulator and a higher-version APK signed with the same key as the installed test build. On Windows, `node scripts/create-android-update-fixture.cjs` from the repository root creates a tiny fixture in the temporary directory. Push it to `/sdcard/Android/data/app.august.nativejournal.debug/files/qa-update.apk`, then use `adb -s emulator-5554 shell run-as app.august.nativejournal.debug cp /sdcard/Android/data/app.august.nativejournal.debug/files/qa-update.apk files/qa-update.apk`. Run `AppUpdateIntegrationTest` to check the update buttons, DownloadManager, verification, controller recreation, installer intent, and corrupt-download rejection. Run it with the install-source permission both denied and allowed to exercise both system intents. **Never install the fixture:** it deliberately contains no application code and exists only to verify the updater.

## Review and writing behavior

Version 0.14 uses a shared pink/lilac backdrop, translucent cards, and theme-aware text on Journal, Tasks, Review, and Settings. Journal opens directly into the writing surface. Tasks defaults to a readable board, with separate Calendar and Focus modes. Calendar has Monday-first month navigation, due-date indicators, a selected-day agenda, and All dates to recover undated tasks. Deadlines are grouped in the phone's local timezone. A shared offset-aware timestamp parser accepts both UTC timestamps and numeric offsets on Android 8, including for reviews, widgets, reminder delivery, and Calendar export.

Phone notifications and Google Calendar are separate. Native Google sign-in does not carry the website's encrypted Calendar cookie, so native uploads cannot automatically use a Calendar connection made in a browser. Manually created tasks also do not create Google events. For a saved dated task, open Edit and choose **Add to calendar**. August opens the installed Calendar editor with the exact deadline and source text, or the Google Calendar web editor if no calendar app handles it. Choose the Google calendar and notification, then save. Opening that editor does not mark the task as synced or completed. Save title/date edits in August first before exporting. The website's dated task cards offer the same explicit Calendar action. For automatically created reminder events from a connected web session, the alert is now at the requested reminder time; ordinary events retain 10- and 30-minute advance alerts. This does not repair notifications on previously created Google events.

The website autosaves drafts while writing. Changing browser tabs or moving focus outside the textarea leaves the draft editable; **Organize now** files it explicitly. Navigating to Tasks or Review keeps the same unfinished draft open when you return. `node tests/browser-draft.cjs` runs the real composer/hook against an isolated synthetic API using temporary esbuild/Playwright packages, without a localhost app or account credentials.

Review ranges include the date a moment was written as well as its event date and later plan activity. A new recollection of an older event therefore appears in a recent review. Android reads saved moments independently of AI generation, shows available device-cached writing during refresh or a network failure, and keeps the selected range's saved moments readable after a reflection arrives. Older context remains available to the reflection's source links.

The writing editor marks plans, events, and reflections while a sentence is still being typed. These are writing hints; server extraction determines the saved tasks. Brief cursor sparkles accompany typing. Confirmed saves send themed passage chips to Tasks or Review, with a destination-tab response. These effects use Compose animation timing and follow Android's animation duration setting.

The welcome cover, journal editor, review cover, and task controls share a frosted pink/lilac style with readable light and dark palettes. The journal launcher mark includes adaptive and monochrome variants.

Before replacing the public APK, verify that its signing certificate matches the previously published installer. The public preview APK (v0.10.0+) uses a dedicated persistent keystore configured via `AUGUST_KEYSTORE` or the gitignored `apps/android/keystore.properties`. Back up that keystore and its credentials outside version control; losing or changing it would prevent in-place updates for installed apps.
