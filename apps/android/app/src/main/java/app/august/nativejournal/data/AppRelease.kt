package app.august.nativejournal.data

import app.august.nativejournal.BuildConfig
import kotlinx.serialization.Serializable

const val PUBLIC_JOURNAL = "https://august-topaz.vercel.app"
private const val APK_PATH = "/downloads/august-android-preview.apk"

@Serializable
data class AppRelease(val version: String, val versionCode: Int, val applicationId: String,
    val bytes: Long, val sha256: String, val signerSha256: String? = null) {
    val downloadUrl get() = "$PUBLIC_JOURNAL$APK_PATH?v=$versionCode"
}

suspend fun availableAppUpdate(): AppRelease? {
    val manifest = AugustHttp().request("$PUBLIC_JOURNAL/downloads/android-release.json?t=${System.currentTimeMillis()}", timeoutSeconds = 15)
    val release = AugustJson.decodeFromString<AppRelease>(manifest)
    check(release.applicationId == BuildConfig.APPLICATION_ID && release.versionCode > 0 && release.version.isNotBlank()) {
        "The website doesn't have an update for this build."
    }
    require(release.bytes in 1..209_715_200 && release.sha256.matches(Regex("[a-fA-F0-9]{64}"))) { "The update information is incomplete. Try again later." }
    return release.takeIf { it.versionCode > BuildConfig.VERSION_CODE }
}

fun validateUpdateIdentity(release: AppRelease, packageName: String, versionCode: Long,
    installedSigners: Set<String>, downloadedSigners: Set<String>) {
    require(packageName == release.applicationId && versionCode == release.versionCode.toLong()) { "This download isn't the expected August update." }
    require(installedSigners.isNotEmpty() && installedSigners == downloadedSigners) {
        "This download uses a different signing key and cannot update this app. The publisher needs to provide a compatible update."
    }
}
