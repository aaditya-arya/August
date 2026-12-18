package app.august.nativejournal.data

import java.time.Instant
import java.time.Duration

/** Match the API's period rules, without waiting for an AI reflection. */
fun selectedReviewMoments(moments: List<Moment>, days: String, now: Instant = Instant.now()): List<Moment> {
    require(days in listOf("7", "30", "all"))
    val start = if (days == "all") null else now.minus(Duration.ofDays(days.toLong()))
    fun inWindow(value: String?): Boolean {
        val time = value?.let { runCatching { parseJournalInstant(it) }.getOrNull() } ?: return false
        return !time.isAfter(now) && (start == null || !time.isBefore(start))
    }
    return moments.filter { moment ->
        // All time must also retain older imported moments with malformed dates.
        days == "all" || inWindow(moment.eventTimestamp) || inWindow(moment.createdAt) ||
            inWindow(moment.reviewState?.updatedAt ?: moment.calendarAction?.reviewState?.updatedAt)
    }.distinctBy { it.id }
}

fun savedReviewSummary(moments: List<Moment>, days: String, now: Instant = Instant.now()): ReviewResponse {
    val entries = selectedReviewMoments(moments, days, now)
    return ReviewResponse("saved", entries = entries, selectedCount = entries.size,
        period = ReviewPeriod(days, if (days == "all") null else now.minus(Duration.ofDays(days.toLong())).toString(), now.toString()))
}
