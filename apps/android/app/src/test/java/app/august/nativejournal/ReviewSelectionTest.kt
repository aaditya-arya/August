package app.august.nativejournal

import app.august.nativejournal.data.*
import org.junit.Assert.*
import org.junit.Test
import java.time.Instant

class ReviewSelectionTest {
    private val now = Instant.parse("2026-12-01T10:00:00Z")
    private fun moment(id: String, event: String, created: String = event) = Moment(id, "A saved thought", "Quiet_Moment", eventTimestamp = event, createdAt = created)

    @Test fun thirtyDaysAndAllTimeRetainOlderWritingWithoutMixingTheRanges() {
        val week = moment("week", "2026-11-29T10:00:00Z")
        val month = moment("month", "2026-11-12T10:00:00Z")
        val old = moment("old", "2026-08-01T10:00:00Z")
        val entries = listOf(week, month, old)
        assertEquals(listOf("week"), selectedReviewMoments(entries, "7", now).map { it.id })
        assertEquals(listOf("week", "month"), selectedReviewMoments(entries, "30", now).map { it.id })
        assertEquals(entries, selectedReviewMoments(entries, "all", now))
    }

    @Test fun recentlyWrittenRecollectionsFuturePlansAndCompletedOldTasksAppear() {
        val recollection = moment("recollection", "2020-01-01T10:00:00Z", "2026-11-30T10:00:00Z")
        val future = moment("future", "2027-01-01T10:00:00Z", "2026-11-30T10:00:00Z")
        val completed = moment("completed", "2026-01-01T10:00:00Z").copy(calendarAction = MomentAction(ReviewActivity("2026-11-30T10:00:00Z")))
        val summary = savedReviewSummary(listOf(recollection, future, completed), "7", now)
        assertEquals(3, summary.selectedCount)
        assertEquals("7", summary.period!!.days)
        assertNull(summary.review)
    }

    @Test fun allTimeDoesNotLoseImportedWritingWithAnUnreadableDate() {
        val imported = moment("imported", "invalid")
        assertEquals(listOf(imported), selectedReviewMoments(listOf(imported), "all", now))
        assertTrue(selectedReviewMoments(listOf(imported), "30", now).isEmpty())
    }
}
