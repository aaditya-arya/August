package app.august.nativejournal

import android.graphics.Bitmap
import android.provider.CalendarContract
import androidx.compose.foundation.layout.*
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.dp
import androidx.test.platform.app.InstrumentationRegistry
import app.august.nativejournal.data.*
import app.august.nativejournal.ui.*
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import java.io.File
import java.time.*
import java.time.format.DateTimeFormatter

class GlassCalendarScreensTest {
    @get:Rule val compose = createComposeRule()
    private val now = Instant.now().toString()
    private fun task(id: String, due: LocalDate?) = JournalTask(id, id, id,
        due?.atTime(9, 0)?.atZone(ZoneId.systemDefault())?.toInstant()?.toString(), updatedAt = now, createdAt = now)

    @Test fun universeShowsSourceHistoryAndClarifiesWithoutChangingTheJournal() {
        var answered = false
        val entry = """{"id":"x","name":"Paging","quote":"The library analogy finally made paging click.","intent":"understood","at":"2026-12-15T12:00:00Z","owner":"self","options":[]}"""
        val question = """{"id":"y","name":"Mercury","quote":"Mercury is fascinating.","intent":"interested","at":"2026-12-16T12:00:00Z","owner":"self","options":["Planet","Element"]}"""
        compose.setContent { AugustTheme("dark", styleSystemBars = false) {
            AugustBackdrop {
                UniverseScreen(false) { action, target, value ->
                    if (action == "answer" && target == "y" && value == "Planet") answered = true
                    """{"groups":[{"id":"g","path":["Learning","Operating systems"],"items":["a"]}],"items":[{"id":"a","name":"Paging","status":"Understood","history":[$entry]}],"jobs":[],"pending":[${if (answered) "" else question}]}"""
                }
            }
        } }
        compose.waitUntil(5000) { compose.onAllNodesWithText("Planet").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithText("Planet").performClick()
        compose.waitUntil(5000) { compose.onAllNodesWithText("Planet").fetchSemanticsNodes().isEmpty() }
        compose.onNodeWithText("Paging", substring = true).performClick()
        compose.onNodeWithText("The library analogy finally made paging click.").assertIsDisplayed()
        capture("universe-android.png")
    }

    @Test fun calendarBrowsesBeyondTheCurrentWeekAndFiltersTheAgenda() {
        val future = LocalDate.now().plusMonths(2).withDayOfMonth(15)
        compose.setContent { AugustTheme("light", styleSystemBars = false) {
            AugustBackdrop {
                TasksScreen(JournalUiState(booting = false, preview = true, tasks = listOf(task("Future task", future), task("Undated task", null))),
                    refresh = {}, complete = { _, _ -> }, edit = { _, _, _ -> }, add = {}, reminders = {}, write = {})
            }
        } }
        compose.onNodeWithText("Calendar").performClick()
        repeat(2) { compose.onNodeWithContentDescription("Next month").performScrollTo().performClick() }
        val description = "${future.format(DateTimeFormatter.ofPattern("EEEE, MMMM d, yyyy"))}, 1 task"
        compose.onNodeWithContentDescription(description).performScrollTo().performClick()
        compose.onNodeWithText("Undated task").assertDoesNotExist()
        compose.onNodeWithText("Future task").performScrollTo().assertIsDisplayed()
        capture("task-calendar-light.png")
        compose.onNodeWithText("All dates").performScrollTo().performClick()
        compose.onNodeWithText("Undated task").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("Board", useUnmergedTree = true).performScrollTo().performClick()
        compose.onNodeWithText("Undated task").assertExists()
    }

    @Test fun glassJournalLightKeepsNativeInputReadable() = journal("light")
    @Test fun glassJournalDarkKeepsNativeInputReadable() = journal("dark")
    @Test fun darkCalendarKeepsItsSelectedDayAndTaskIndicator() {
        val date = LocalDate.now().withDayOfMonth(10)
        var selected by mutableStateOf<Long?>(null)
        compose.setContent { AugustTheme("dark", styleSystemBars = false) {
            AugustBackdrop {
                Box(Modifier.padding(top = 36.dp, start = 18.dp, end = 18.dp)) {
                    TaskCalendar(listOf(task("Call Mum", date)), selected) { selected = it }
                }
            }
        } }
        val description = "${date.format(DateTimeFormatter.ofPattern("EEEE, MMMM d, yyyy"))}, 1 task"
        compose.onNodeWithContentDescription(description).performClick().assertIsSelected()
        capture("task-calendar-dark.png")
    }
    private fun journal(appearance: String) {
        var writing by mutableStateOf("")
        compose.setContent { AugustTheme(appearance, styleSystemBars = false) {
            AugustBackdrop {
                Box(Modifier.fillMaxSize().statusBarsPadding()) {
                    MomentsScreen(JournalUiState(booting = false, preview = true, draft = writing), selected = {}, edit = { writing = it }, save = {}, retry = {}, dismissReceipt = {}, openTasks = {})
                }
            }
        } }
        capture("journal-glass-$appearance-empty.png")
        compose.onNodeWithContentDescription("Write your moment").performTextInput("A quiet thought. Call Mum tomorrow. ✦")
        compose.onNodeWithContentDescription("Write your moment").assertTextEquals("A quiet thought. Call Mum tomorrow. ✦")
        capture("journal-glass-$appearance.png")
    }

    @Test fun calendarIntentCarriesTheExactTimeAndOpensTheCalendarEditor() {
        val entry = taskCalendarEntry("Call Mum", "My source note", "2026-12-19T09:00:00+05:30")!!
        val intent = calendarInsertIntent(entry)
        assertEquals(android.content.Intent.ACTION_INSERT, intent.action)
        assertEquals(CalendarContract.Events.CONTENT_URI, intent.data)
        assertEquals(entry.startMillis, intent.getLongExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, -1))
        assertEquals(entry.endMillis, intent.getLongExtra(CalendarContract.EXTRA_EVENT_END_TIME, -1))
        assertEquals(entry.title, intent.getStringExtra(CalendarContract.Events.TITLE))
        assertEquals(Instant.parse("2026-12-19T03:30:00Z"), parseJournalInstant("2026-12-19T09:00:00+05:30"))
        assertEquals(Instant.parse("2026-12-19T03:30:00Z"), parseJournalInstant("2026-12-18T22:30:00-05:00"))
        assertEquals(LocalDate.of(2026, 12, 18), taskDay(task("Across midnight", null).copy(dueAt = "2026-12-19T00:15:00+05:30"), ZoneId.of("UTC")))
    }

    private fun capture(name: String) {
        compose.waitForIdle()
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        instrumentation.uiAutomation.takeScreenshot()?.let { bitmap ->
            File(instrumentation.targetContext.cacheDir, name).outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
        }
    }
}
