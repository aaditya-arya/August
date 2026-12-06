package app.august.nativejournal

import android.app.Application
import android.content.Intent
import android.graphics.Bitmap
import android.os.SystemClock
import android.provider.Settings
import android.view.KeyEvent
import androidx.activity.compose.setContent
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.ViewModelStore
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import app.august.nativejournal.data.*
import app.august.nativejournal.ui.AppUpdateCard
import app.august.nativejournal.ui.AugustTheme
import kotlinx.coroutines.runBlocking
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okio.Buffer
import org.junit.*
import org.junit.Assert.*
import org.junit.runner.RunWith
import java.io.File
import java.security.MessageDigest

/** Uses a tiny, locally signed, higher-version APK fixture. Never installs it. */
@RunWith(AndroidJUnit4::class)
class AppUpdateIntegrationTest {
    @get:Rule val compose = createAndroidComposeRule<MainActivity>()
    private val context get() = InstrumentationRegistry.getInstrumentation().targetContext
    private val server = MockWebServer()
    private val stores = mutableListOf<ViewModelStore>()
    private lateinit var release: AppRelease
    private lateinit var bytes: ByteArray
    private lateinit var updater: AppUpdateViewModel

    private fun model(): AppUpdateViewModel {
        val store = ViewModelStore().also { stores += it }
        return ViewModelProvider(store, object : ViewModelProvider.Factory {
            @Suppress("UNCHECKED_CAST") override fun <T : ViewModel> create(modelClass: Class<T>): T =
                AppUpdateViewModel(context.applicationContext as Application, object : AppUpdateSource {
                    override suspend fun latest() = release
                    override fun url(release: AppRelease) = server.url("/update.apk").toString()
                }) as T
        })[AppUpdateViewModel::class.java]
    }

    @Before fun prepare() {
        val fixture = File(context.filesDir, "qa-update.apk")
        Assume.assumeTrue("Generate and push a compatible APK fixture before this test; see Android README.", fixture.isFile)
        bytes = fixture.readBytes()
        val sha = MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }
        release = AppRelease("update-test", BuildConfig.VERSION_CODE + 1, BuildConfig.APPLICATION_ID, bytes.size.toLong(), sha)
        context.getSharedPreferences("august-app-updates", 0).edit().clear().commit()
        server.start()
        compose.runOnUiThread { updater = model() }
    }

    @After fun cleanup() {
        if (::updater.isInitialized) {
            compose.runOnUiThread { updater.cancelDownload(); stores.forEach { it.clear() } }
            server.shutdown()
        }
    }

    @Test fun updateButtonsDownloadVerifyResumeAndOfferTheSystemInstaller() {
        server.enqueue(MockResponse().setHeader("Content-Type", "application/vnd.android.package-archive").setBody(Buffer().write(bytes)))
        compose.activity.setContent { AugustTheme("light") { AppUpdateCard(updater) } }
        compose.onNodeWithText("Check for updates").performClick()
        compose.waitUntil(10_000) { updater.state.value.phase == UpdatePhase.Available }
        compose.onNodeWithText("Download update").performClick()
        compose.waitUntil(30_000) { updater.state.value.phase in listOf(UpdatePhase.Ready, UpdatePhase.Error) }
        assertEquals(updater.state.value.message, UpdatePhase.Ready, updater.state.value.phase)
        compose.onNodeWithText("Install update").assertIsDisplayed()
        // Recreate the controller: a completed system download must still be found.
        compose.runOnUiThread { stores.first().clear(); updater = model(); updater.resumeDownload() }
        compose.waitUntil(15_000) { updater.state.value.phase in listOf(UpdatePhase.Ready, UpdatePhase.Error) }
        assertEquals(updater.state.value.message, UpdatePhase.Ready, updater.state.value.phase)
        val intent = runBlocking { updater.installIntent() }!!
        if (context.packageManager.canRequestPackageInstalls()) {
            assertEquals(Intent.ACTION_VIEW, intent.action)
            assertEquals("content", intent.data!!.scheme)
            assertEquals("application/vnd.android.package-archive", intent.type)
            assertTrue(intent.flags and Intent.FLAG_GRANT_READ_URI_PERMISSION != 0)
            assertArrayEquals(bytes, context.contentResolver.openInputStream(intent.data!!)!!.use { it.readBytes() })
            val automation = InstrumentationRegistry.getInstrumentation().uiAutomation
            compose.runOnUiThread { compose.activity.startActivity(intent) }
            try {
                val deadline = SystemClock.elapsedRealtime() + 10_000
                var offered = false
                while (!offered && SystemClock.elapsedRealtime() < deadline) {
                    offered = automation.rootInActiveWindow?.findAccessibilityNodeInfosByText("Install")?.any {
                        it.className.toString() == "android.widget.Button" && it.text.toString().equals("Install", true) && it.isEnabled
                    } == true
                    if (!offered) SystemClock.sleep(100)
                }
                automation.takeScreenshot()?.let { picture -> File(context.cacheDir, "update-system-installer.png").outputStream().use { picture.compress(Bitmap.CompressFormat.PNG, 100, it) } }
                assertTrue("Android must offer its install confirmation for the verified update.", offered)
            } finally {
                // Inspect the confirmation, then cancel it. Never install the fixture.
                automation.injectInputEvent(KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_BACK), true)
                automation.injectInputEvent(KeyEvent(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_BACK), true)
            }
        } else {
            assertEquals(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, intent.action)
            assertEquals("package:${BuildConfig.APPLICATION_ID}", intent.data.toString())
        }
        assertNotNull(intent.resolveActivity(context.packageManager))
    }

    @Test fun corruptDownloadsAreRejectedBeforeInstallation() {
        release = release.copy(sha256 = "0".repeat(64))
        server.enqueue(MockResponse().setBody(Buffer().write(bytes)))
        compose.runOnUiThread { updater.check() }
        compose.waitUntil(10_000) { updater.state.value.phase == UpdatePhase.Available }
        compose.runOnUiThread { updater.download() }
        compose.waitUntil(30_000) { updater.state.value.phase in listOf(UpdatePhase.Ready, UpdatePhase.Error) }
        assertEquals(UpdatePhase.Error, updater.state.value.phase)
        assertTrue(updater.state.value.message!!.contains("couldn't be verified"))
        assertNull(runBlocking { updater.installIntent() })
    }
}
