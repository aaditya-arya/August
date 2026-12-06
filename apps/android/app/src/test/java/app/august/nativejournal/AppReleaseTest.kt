package app.august.nativejournal

import app.august.nativejournal.data.*
import org.junit.Assert.*
import org.junit.Test

class AppReleaseTest {
    private val release = AppRelease("0.11.0", 11, "app.august.nativejournal.debug", 1200, "a".repeat(64))
    @Test fun onlyTheExpectedPackageVersionAndInstalledSigningKeyAreAccepted() {
        validateUpdateIdentity(release, release.applicationId, 11, setOf("original-key"), setOf("original-key"))
        for (invalid in listOf<() -> Unit>(
            { validateUpdateIdentity(release, "another.package", 11, setOf("key"), setOf("key")) },
            { validateUpdateIdentity(release, release.applicationId, 10, setOf("key"), setOf("key")) },
            { validateUpdateIdentity(release, release.applicationId, 11, setOf("key"), setOf("other-key")) },
            { validateUpdateIdentity(release, release.applicationId, 11, emptySet(), emptySet()) },
        )) assertTrue(runCatching(invalid).exceptionOrNull() is IllegalArgumentException)
    }
}
