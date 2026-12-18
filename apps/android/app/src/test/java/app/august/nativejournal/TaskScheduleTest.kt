package app.august.nativejournal

import app.august.nativejournal.data.*
import org.junit.Assert.*
import org.junit.Test
import java.time.*

class TaskScheduleTest {
    @Test fun calendarCellsAlignMondayAndHandleLeapYearsAndYearBoundaries() {
        for (month in listOf(YearMonth.of(2028, 2), YearMonth.of(2026, 12), YearMonth.of(2027, 1))) {
            val cells = monthCells(month)
            assertEquals(0, cells.size % 7)
            assertEquals(month.lengthOfMonth(), cells.count { it != null })
            assertEquals(month.atDay(1).dayOfWeek.value - 1, cells.indexOfFirst { it != null })
            assertEquals(month.atEndOfMonth(), cells.filterNotNull().last())
        }
    }
    @Test fun scheduleUsesTheWritersLocalDateAcrossMidnight() {
        val task = JournalTask("task", "Call Mum", "Call Mum", "2026-12-18T23:00:00Z", updatedAt = "", createdAt = "")
        assertEquals(LocalDate.of(2026, 12, 19), taskDay(task, ZoneId.of("Asia/Kolkata")))
        assertEquals(LocalDate.of(2026, 12, 18), taskDay(task, ZoneId.of("America/New_York")))
        assertNull(taskDay(task.copy(dueAt = null)))
        assertNull(taskDay(task.copy(dueAt = "invalid")))
    }
    @Test fun calendarExportPreservesTheExactDeadlineAndDoesNotInventOne() {
        val entry = taskCalendarEntry("Call Mum", "Original words", "2026-12-19T09:00:00+05:30")!!
        assertEquals("Call Mum", entry.title)
        assertEquals("Original words", entry.description)
        assertEquals(Instant.parse("2026-12-19T03:30:00Z").toEpochMilli(), entry.startMillis)
        assertEquals(30 * 60 * 1000L, entry.endMillis - entry.startMillis)
        assertNull(taskCalendarEntry("Undated", "", null))
        assertNull(taskCalendarEntry("Invalid", "", "tomorrow"))
    }
}
