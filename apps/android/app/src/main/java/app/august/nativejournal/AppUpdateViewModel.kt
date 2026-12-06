package app.august.nativejournal

import android.app.Application
import android.app.DownloadManager
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.os.Build
import android.os.Environment
import android.provider.Settings
import androidx.core.content.FileProvider
import androidx.core.net.toUri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import app.august.nativejournal.data.*
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.encodeToString
import java.io.File
import java.security.MessageDigest

enum class UpdatePhase { Idle, Checking, Current, Available, Preparing, Downloading, Verifying, Ready, Error }
data class UpdateState(val phase: UpdatePhase = UpdatePhase.Idle, val release: AppRelease? = null,
    val progress: Float = 0f, val message: String? = null)

interface AppUpdateSource {
    suspend fun latest(): AppRelease?
    fun url(release: AppRelease): String = release.downloadUrl
}
private object WebsiteUpdates : AppUpdateSource { override suspend fun latest() = availableAppUpdate() }

class AppUpdateViewModel @JvmOverloads constructor(application: Application,
    private val source: AppUpdateSource = WebsiteUpdates) : AndroidViewModel(application) {
    private val app get() = getApplication<Application>()
    private val downloads get() = app.getSystemService(DownloadManager::class.java)
    private val preferences = application.getSharedPreferences("august-app-updates", 0)
    private val mutable = MutableStateFlow(UpdateState())
    val state = mutable.asStateFlow()
    private var polling: Job? = null

    private fun file(release: AppRelease): File {
        val directory = app.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: error("Update storage isn't available. Try again.")
        return File(directory, "updates/august-${release.versionCode}.apk")
    }

    fun check() {
        if (mutable.value.phase in listOf(UpdatePhase.Checking, UpdatePhase.Preparing, UpdatePhase.Downloading, UpdatePhase.Verifying)) return
        viewModelScope.launch {
            mutable.value = UpdateState(UpdatePhase.Checking)
            try {
                val release = source.latest()
                mutable.value = UpdateState(if (release == null) UpdatePhase.Current else UpdatePhase.Available, release)
            } catch (error: Exception) { failed(error) }
        }
    }

    fun checkSilently() {
        if (mutable.value.phase != UpdatePhase.Idle) return
        viewModelScope.launch {
            try {
                val release = source.latest()
                if (release != null && mutable.value.phase == UpdatePhase.Idle) {
                    mutable.value = UpdateState(UpdatePhase.Available, release)
                }
            } catch (error: Exception) {
                if (error is CancellationException) throw error
            }
        }
    }

    fun download() {
        val release = mutable.value.release ?: return
        if (mutable.value.phase != UpdatePhase.Available) return
        mutable.value = UpdateState(UpdatePhase.Preparing, release)
        viewModelScope.launch {
            try {
                withContext(Dispatchers.IO) {
                    val target = file(release)
                    check(target.parentFile?.mkdirs() == true || target.parentFile?.isDirectory == true) { "Couldn't prepare the update download." }
                    if (target.exists()) check(target.delete()) { "Couldn't replace the previous update download." }
                    val request = DownloadManager.Request(source.url(release).toUri())
                        .setTitle("August ${release.version}").setDescription("Downloading your app update")
                        .setMimeType("application/vnd.android.package-archive")
                        .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                        .setDestinationInExternalFilesDir(app, Environment.DIRECTORY_DOWNLOADS, "updates/${target.name}")
                    val id = downloads.enqueue(request)
                    check(preferences.edit().putLong("download", id).putString("release", AugustJson.encodeToString(release)).commit()) {
                        "Couldn't keep track of this download. Try again."
                    }
                }
                resumeDownload()
            } catch (error: Exception) { failed(error) }
        }
    }

    fun resumeDownload() {
        if (polling?.isActive == true) return
        val id = preferences.getLong("download", -1)
        val release = preferences.getString("release", null)?.let { runCatching { AugustJson.decodeFromString<AppRelease>(it) }.getOrNull() } ?: return
        if (id < 0 || release.versionCode <= BuildConfig.VERSION_CODE) {
            preferences.edit().clear().apply()
            return
        }
        polling = viewModelScope.launch {
            try {
                while (isActive) {
                    val result = withContext(Dispatchers.IO) {
                        val cursor = downloads.query(DownloadManager.Query().setFilterById(id)) ?: error("Couldn't read the update download.")
                        cursor.use {
                            check(cursor.moveToFirst()) { "The download was removed. Check for updates to try again." }
                            Triple(cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)),
                                cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)),
                                cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES)))
                        }
                    }
                    when (result.first) {
                        DownloadManager.STATUS_SUCCESSFUL -> {
                            mutable.value = UpdateState(UpdatePhase.Verifying, release)
                            withContext(Dispatchers.IO) { verify(release) }
                            mutable.value = UpdateState(UpdatePhase.Ready, release)
                            break
                        }
                        DownloadManager.STATUS_FAILED -> error("The update download couldn't finish. Check for updates to retry.")
                        else -> mutable.value = UpdateState(UpdatePhase.Downloading, release,
                            if (result.third > 0) (result.second.toFloat() / result.third).coerceIn(0f, 1f) else 0f,
                            if (result.first == DownloadManager.STATUS_PAUSED) "Waiting for a connection…" else null)
                    }
                    delay(750)
                }
            } catch (error: Exception) { failed(error); preferences.edit().clear().apply() }
        }
    }

    fun cancelDownload() {
        polling?.cancel()
        val id = preferences.getLong("download", -1)
        preferences.edit().clear().apply()
        mutable.value = UpdateState()
        if (id >= 0) viewModelScope.launch(Dispatchers.IO) { downloads.remove(id) }
    }

    /** Returns a system screen; Android, rather than August, confirms installation. */
    suspend fun installIntent(): Intent? {
        val release = mutable.value.release ?: return null
        if (mutable.value.phase != UpdatePhase.Ready) return null
        if (!app.packageManager.canRequestPackageInstalls()) {
            return Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, "package:${BuildConfig.APPLICATION_ID}".toUri())
        }
        return try {
            withContext(Dispatchers.IO) { verify(release) }
            val uri = FileProvider.getUriForFile(app, "${BuildConfig.APPLICATION_ID}.updates", file(release))
            Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        } catch (error: Exception) { failed(error); null }
    }

    @Suppress("DEPRECATION")
    private fun verify(release: AppRelease) {
        val target = file(release)
        require(target.isFile && target.length() == release.bytes) { "The update download is incomplete. Check for updates to retry." }
        val digest = MessageDigest.getInstance("SHA-256")
        target.inputStream().use { input ->
            val buffer = ByteArray(32 * 1024)
            while (true) { val size = input.read(buffer); if (size < 0) break; digest.update(buffer, 0, size) }
        }
        require(digest.digest().joinToString("") { "%02x".format(it) }.equals(release.sha256, ignoreCase = true)) {
            "The update couldn't be verified. Check for updates to download it again."
        }
        val manager = app.packageManager
        val archive = manager.getPackageArchiveInfo(target.absolutePath, PackageManager.GET_SIGNATURES)
            ?: error("Android couldn't read the downloaded update.")
        val installed = manager.getPackageInfo(BuildConfig.APPLICATION_ID, PackageManager.GET_SIGNATURES)
        fun signers(info: PackageInfo) = info.signatures.orEmpty().map { signature ->
            MessageDigest.getInstance("SHA-256").digest(signature.toByteArray()).joinToString("") { "%02x".format(it) }
        }.toSet()
        validateUpdateIdentity(release, archive.packageName,
            if (Build.VERSION.SDK_INT >= 28) archive.longVersionCode else archive.versionCode.toLong(), signers(installed), signers(archive))
    }

    fun failed(error: Exception) {
        if (error is CancellationException) throw error
        mutable.value = UpdateState(UpdatePhase.Error, message = error.message ?: "Couldn't check for an update. Try again.")
    }
}
