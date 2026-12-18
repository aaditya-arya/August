package app.august.nativejournal.data

import java.time.*

// Android 8's Instant parser rejects numeric offsets accepted on newer JDKs.
// API responses can contain either Z or an explicit offset such as +05:30.
fun parseJournalInstant(value: String): Instant = OffsetDateTime.parse(value).toInstant()

fun taskDay(task: JournalTask, zone: ZoneId = ZoneId.systemDefault()): LocalDate? =
    task.dueAt?.let { runCatching { parseJournalInstant(it).atZone(zone).toLocalDate() }.getOrNull() }

/** Monday-first cells, including empty leading/trailing days, without timezone shifts. */
fun monthCells(month: YearMonth): List<LocalDate?> {
    val offset = month.atDay(1).dayOfWeek.value - 1
    val count = ((offset + month.lengthOfMonth() + 6) / 7) * 7
    return List(count) { index -> (index - offset + 1).takeIf { it in 1..month.lengthOfMonth() }?.let(month::atDay) }
}

data class CalendarEntry(val title: String, val description: String, val startMillis: Long, val endMillis: Long)
fun taskCalendarEntry(title: String, content: String, dueAt: String?): CalendarEntry? = dueAt?.let {
    runCatching { parseJournalInstant(it).toEpochMilli() }.getOrNull()?.let { start ->
        CalendarEntry(title, content, start, start + 30 * 60 * 1000)
    }
}
