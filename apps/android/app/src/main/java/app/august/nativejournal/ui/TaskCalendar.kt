package app.august.nativejournal.ui

import android.content.Context
import android.content.Intent
import android.provider.CalendarContract
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import app.august.nativejournal.data.*
import java.time.*
import java.time.format.DateTimeFormatter
import java.net.URLEncoder

fun calendarInsertIntent(entry: CalendarEntry) = Intent(Intent.ACTION_INSERT, CalendarContract.Events.CONTENT_URI)
    .putExtra(CalendarContract.Events.TITLE, entry.title)
    .putExtra(CalendarContract.Events.DESCRIPTION, entry.description)
    .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, entry.startMillis)
    .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, entry.endMillis)

fun openCalendarEntry(context: Context, entry: CalendarEntry) {
    try { context.startActivity(calendarInsertIntent(entry)) }
    catch (_: android.content.ActivityNotFoundException) {
        val format = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'").withZone(ZoneOffset.UTC)
        val dates = "${format.format(Instant.ofEpochMilli(entry.startMillis))}/${format.format(Instant.ofEpochMilli(entry.endMillis))}"
        val url = "https://calendar.google.com/calendar/render?action=TEMPLATE&text=${URLEncoder.encode(entry.title, "UTF-8")}&dates=$dates&details=${URLEncoder.encode(entry.description, "UTF-8")}"
        try { context.startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url))) }
        catch (_: android.content.ActivityNotFoundException) { Toast.makeText(context, "Install a calendar app or browser to add this event.", Toast.LENGTH_LONG).show() }
    }
}

@Composable
internal fun TaskCalendar(tasks: List<JournalTask>, selected: Long?, choose: (Long?) -> Unit) {
    val today = LocalDate.now()
    var monthText by rememberSaveable { mutableStateOf((selected?.let(LocalDate::ofEpochDay)?.let(YearMonth::from) ?: YearMonth.now()).toString()) }
    val month = YearMonth.parse(monthText)
    val counts = remember(tasks) { tasks.mapNotNull { taskDay(it) }.groupingBy { it }.eachCount() }
    GlassCard(Modifier.fillMaxWidth(), shape = RoundedCornerShape(28.dp)) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(month.format(DateTimeFormatter.ofPattern("MMMM yyyy")), Modifier.weight(1f), style = MaterialTheme.typography.titleLarge, color = surfacePrimaryInk())
                IconButton(onClick = { monthText = month.minusMonths(1).toString() }) { Icon(Icons.AutoMirrored.Filled.KeyboardArrowLeft, "Previous month", tint = surfacePrimaryInk()) }
                IconButton(onClick = { monthText = month.plusMonths(1).toString() }) { Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, "Next month", tint = surfacePrimaryInk()) }
            }
            Row { listOf("M", "T", "W", "T", "F", "S", "S").forEach { Text(it, Modifier.weight(1f), color = surfaceSecondaryInk(), textAlign = androidx.compose.ui.text.style.TextAlign.Center, style = MaterialTheme.typography.labelSmall) } }
            monthCells(month).chunked(7).forEach { week ->
                Row(Modifier.fillMaxWidth()) {
                    week.forEach { day ->
                        Box(Modifier.weight(1f).height(46.dp), contentAlignment = Alignment.Center) {
                            if (day != null) {
                                val picked = selected == day.toEpochDay()
                                val count = counts[day] ?: 0
                                Surface(onClick = { choose(if (picked) null else day.toEpochDay()) },
                                    color = if (picked) MaterialTheme.colorScheme.primary else androidx.compose.ui.graphics.Color.Transparent,
                                    contentColor = if (picked) MaterialTheme.colorScheme.onPrimary else surfacePrimaryInk(),
                                    shape = CircleShape,
                                    modifier = Modifier.fillMaxWidth().height(44.dp).semantics {
                                        contentDescription = "${day.format(DateTimeFormatter.ofPattern("EEEE, MMMM d, yyyy"))}, $count ${if (count == 1) "task" else "tasks"}"
                                        this.selected = picked
                                    }) {
                                    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                                        Text(day.dayOfMonth.toString(), style = if (day == today) MaterialTheme.typography.titleSmall else MaterialTheme.typography.bodyMedium)
                                        Box(Modifier.size(4.dp).background(if (count > 0) LocalContentColor.current else androidx.compose.ui.graphics.Color.Transparent, CircleShape))
                                    }
                                }
                            }
                        }
                    }
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                TextButton(onClick = { choose(null) }) { Text("All dates") }
                TextButton(onClick = { monthText = YearMonth.from(today).toString(); choose(today.toEpochDay()) }) { Text("Today") }
            }
        }
    }
}
