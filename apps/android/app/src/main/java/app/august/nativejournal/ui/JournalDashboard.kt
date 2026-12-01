package app.august.nativejournal.ui

import androidx.compose.foundation.background
import androidx.compose.ui.graphics.Brush
import java.time.LocalTime
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import app.august.nativejournal.JournalUiState
import app.august.nativejournal.data.SaveResponse
import app.august.nativejournal.tasks.TaskRuntime
import java.time.Instant
import java.time.LocalDate
import java.time.format.DateTimeFormatter

@Composable
internal fun JournalDashboard(state: JournalUiState, write: () -> Unit, openTasks: () -> Unit) {
    val today = LocalDate.now()
    val open = state.tasks.count { !it.completed }
    val palette = MaterialTheme.colorScheme
    val greeting = when (LocalTime.now().hour) { in 5..11 -> "Good morning."; in 12..16 -> "Good afternoon."; else -> "Good evening." }
    Surface(modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(30.dp), color = palette.primaryContainer) {
        Column(Modifier.fillMaxWidth().background(Brush.linearGradient(listOf(palette.primaryContainer, palette.surfaceContainerLow))).padding(24.dp), verticalArrangement = Arrangement.spacedBy(20.dp)) {
            Text(today.format(DateTimeFormatter.ofPattern("EEE, MMM d")), style = MaterialTheme.typography.labelLarge, color = palette.primary)
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(greeting, style = MaterialTheme.typography.titleMedium, color = palette.primary)
                    Text(if (state.draft.isBlank()) "A moment,\njust for you." else "Pick up\nyour thought.", style = MaterialTheme.typography.displaySmall.copy(fontFamily = FontFamily.Serif), color = palette.onSurface)
                }
                JournalIllustration(Modifier.size(96.dp))
            }
            Text(if (open == 0) "Let your thoughts settle here. One sentence is enough." else "You have $open open ${if (open == 1) "plan" else "plans"}. Make a little room for yourself, too.", style = MaterialTheme.typography.bodyMedium, color = palette.onSurfaceVariant)
            Button(onClick = write, shape = RoundedCornerShape(18.dp), modifier = Modifier.fillMaxWidth().height(52.dp).semantics { contentDescription = "Write a moment" }) {
                Text(if (state.draft.isBlank()) "Start writing" else "Continue draft")
                Spacer(Modifier.width(10.dp))
                Icon(Icons.AutoMirrored.Filled.ArrowForward, null, Modifier.size(18.dp))
            }
            if (open > 0) TextButton(onClick = openTasks, modifier = Modifier.align(Alignment.CenterHorizontally)) { Text("See your $open open ${if (open == 1) "plan" else "plans"}") }
        }
    }
}

@Composable
internal fun NoteReceipt(receipt: SaveResponse, state: JournalUiState, dismiss: () -> Unit, openTasks: () -> Unit) {
    val tasks = receipt.tasks
    val events = receipt.events
    val context = LocalContext.current
    val hasFutureDate = tasks.any { item ->
        !item.completed && item.dueAt?.let { runCatching { Instant.parse(it).isAfter(Instant.now()) }.getOrDefault(false) } == true
    }
    val notificationsOff = hasFutureDate && (!state.device.taskRemindersEnabled || !TaskRuntime.canNotify(context))
    Card(
        Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(26.dp),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
    ) {
        Column(Modifier.padding(start = 20.dp, end = 12.dp, top = 12.dp, bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Saved from your note", Modifier.weight(1f), style = MaterialTheme.typography.titleLarge)
                IconButton(onClick = dismiss) { Icon(Icons.Default.Close, "Dismiss save summary") }
            }
            Text("${receipt.extractedCount} saved ${if (receipt.extractedCount == 1) "moment" else "moments"}",
                color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
            tasks.take(5).forEach { task ->
                val reminder = task.kind == "reminder"
                ReceiptRow(
                    if (reminder) Icons.Default.Notifications else Icons.Default.Check,
                    task.title, if (reminder) "Reminder" else "Task",
                    if (task.completed) "Completed" else task.dueAt?.let { momentDate(it, "MMM d · h:mm a") }
                        ?: if (reminder) "No time set" else "No deadline",
                )
            }
            events.take(3).forEach { event ->
                ReceiptRow(Icons.Default.DateRange, event.title, "Event", momentDate(event.startsAt, "MMM d · h:mm a"))
                if (event.calendarSynced) Text("Added to Google Calendar", style = MaterialTheme.typography.labelMedium)
            }
            if (tasks.size > 5 || events.size > 3) {
                Text("Showing ${minOf(tasks.size, 5) + minOf(events.size, 3)} of ${tasks.size + events.size} actions.",
                    style = MaterialTheme.typography.labelMedium)
            }
            if (notificationsOff) Text("Phone alerts are off. Turn them on in Tasks.", style = MaterialTheme.typography.bodySmall)
            if (tasks.isNotEmpty()) TextButton(onClick = openTasks) {
                Text("View tasks")
                Spacer(Modifier.width(8.dp))
                Icon(Icons.AutoMirrored.Filled.ArrowForward, null, Modifier.size(16.dp))
            }
        }
    }
}

@Composable
private fun ReceiptRow(icon: androidx.compose.ui.graphics.vector.ImageVector, title: String, kind: String, time: String) {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        Surface(shape = CircleShape, color = MaterialTheme.colorScheme.primaryContainer) {
            Icon(icon, null, Modifier.padding(9.dp).size(18.dp), tint = MaterialTheme.colorScheme.onPrimaryContainer)
        }
        Column {
            Text(title, style = MaterialTheme.typography.titleMedium)
            Text("$kind · $time", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
internal fun plannerTitle() = MaterialTheme.typography.displaySmall.copy(fontFamily = FontFamily.Serif)
