package app.august.nativejournal.ui

import app.august.nativejournal.data.parseJournalInstant

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.InlineTextContent
import androidx.compose.foundation.text.appendInlineContent
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.Placeholder
import androidx.compose.ui.text.PlaceholderVerticalAlign
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.august.nativejournal.JournalUiState
import app.august.nativejournal.data.SaveResponse
import app.august.nativejournal.tasks.TaskRuntime
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.format.DateTimeFormatter

@Composable
internal fun EditorialWritingHero(
    state: JournalUiState,
    edit: (String) -> Unit,
    save: () -> Unit,
    openTasks: () -> Unit,
) {
    val today = LocalDate.now()
    val focus = LocalFocusManager.current
    val keyboard = LocalSoftwareKeyboardController.current
    val ink = surfacePrimaryInk()
    val secondary = surfaceSecondaryInk()
    val open = state.tasks.count { !it.completed }
    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(today.format(DateTimeFormatter.ofPattern("EEEE, MMM d")), style = MaterialTheme.typography.labelLarge, color = secondary)
                Text("A little space\nfor your mind.", style = MaterialTheme.typography.displaySmall.copy(fontWeight = FontWeight.SemiBold), color = ink)
            }
            GlassCard(Modifier.size(62.dp), shape = RoundedCornerShape(22.dp), tintColor = Color(0xFFCCB5EC)) {
                val accent = MaterialTheme.colorScheme.primary
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Canvas(Modifier.size(30.dp)) {
                        drawSparkle(Offset(size.width / 2, size.height / 2), size.minDimension * .4f, accent)
                    }
                }
            }
        }
        GlassCard(Modifier.fillMaxWidth(), shape = RoundedCornerShape(30.dp)) {
            Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text("Your journal", Modifier.weight(1f), style = MaterialTheme.typography.titleLarge, color = ink)
                    Text("JUST FOR YOU", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                }
                WritingEditor(state.draft, state.draftRevision, enabled = !state.saving, edit = edit)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("Thoughts" to Color(0xFFDCD0F3), "Feelings" to Color(0xFFF3D4DF), "Plans" to Color(0xFFD2E6EF)).forEach { (label, tint) ->
                        Surface(shape = RoundedCornerShape(999.dp), color = tint.copy(alpha = if (LocalAugustDark.current) .15f else .65f)) {
                            Text(label, Modifier.padding(horizontal = 12.dp, vertical = 8.dp), style = MaterialTheme.typography.labelMedium, color = ink)
                        }
                    }
                }
                Text(if (!state.preview && !state.draftStored) "Saving your draft…" else "Saved as you write · Filed when you leave Journal", style = MaterialTheme.typography.bodySmall, color = secondary)
                Button(onClick = { focus.clearFocus(force = true); keyboard?.hide(); save() },
                    enabled = state.draft.isNotBlank() && !state.saving,
                    modifier = Modifier.fillMaxWidth().height(52.dp), shape = RoundedCornerShape(999.dp), colors = glassPillButtonColors()) {
                    Text(if (state.saving) "Saving…" else "Save moment", fontWeight = FontWeight.SemiBold)
                    Spacer(Modifier.width(10.dp)); Icon(Icons.AutoMirrored.Filled.ArrowForward, null, Modifier.size(18.dp))
                }
            }
        }
        TextButton(onClick = openTasks, colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.primary)) {
            Icon(Icons.Default.Check, null, Modifier.size(18.dp)); Spacer(Modifier.width(8.dp))
            Text(if (open > 0) "$open open plans · See your tasks" else "Your tasks & calendar")
        }
    }
}

@Composable
internal fun NoteReceipt(receipt: SaveResponse, state: JournalUiState, dismiss: () -> Unit, openTasks: () -> Unit) {
    val tasks = receipt.tasks
    val events = receipt.events
    val context = LocalContext.current
    val hasFutureDate = tasks.any { item ->
        !item.completed && item.dueAt?.let { runCatching { parseJournalInstant(it).isAfter(Instant.now()) }.getOrDefault(false) } == true
    }
    val notificationsOff = hasFutureDate && (!state.device.taskRemindersEnabled || !TaskRuntime.canNotify(context))
    GlassCard(Modifier.fillMaxWidth()) {
        Column(
            Modifier.padding(start = 20.dp, end = 12.dp, top = 14.dp, bottom = 18.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Saved from your note", Modifier.weight(1f), style = MaterialTheme.typography.titleLarge, color = surfacePrimaryInk())
                IconButton(onClick = dismiss) { Icon(Icons.Default.Check, "Dismiss save summary", tint = surfacePrimaryInk()) }
            }
            Text(
                "${receipt.extractedCount} saved ${if (receipt.extractedCount == 1) "moment" else "moments"}",
                color = surfaceSecondaryInk(),
                style = MaterialTheme.typography.bodyMedium,
            )
            tasks.take(5).forEach { task ->
                val reminder = task.kind == "reminder"
                ReceiptRow(
                    if (reminder) Icons.Default.Notifications else Icons.Default.Check,
                    task.title,
                    if (reminder) "Reminder" else "Task",
                    if (task.completed) "Completed" else task.dueAt?.let { momentDate(it, "MMM d · h:mm a") }
                        ?: if (reminder) "No time set" else "No deadline",
                )
            }
            events.take(3).forEach { event ->
                ReceiptRow(Icons.Default.DateRange, event.title, "Event", momentDate(event.startsAt, "MMM d · h:mm a"))
                if (event.calendarSynced) Text("Added to Google Calendar", style = MaterialTheme.typography.labelMedium, color = surfaceSecondaryInk())
            }
            if (tasks.size > 5 || events.size > 3) {
                Text(
                    "Showing ${minOf(tasks.size, 5) + minOf(events.size, 3)} of ${tasks.size + events.size} actions.",
                    style = MaterialTheme.typography.labelMedium,
                    color = surfacePrimaryInk().copy(alpha = 0.80f),
                )
            }
            if (notificationsOff) {
                Text("Phone alerts are off. Turn them on in Tasks.", style = MaterialTheme.typography.bodySmall, color = surfacePrimaryInk().copy(alpha = 0.80f))
            }
            if (tasks.isNotEmpty()) {
                FilledTonalButton(
                    onClick = openTasks,
                    shape = RoundedCornerShape(999.dp),
                    colors = glassTonalButtonColors(),
                ) {
                    Text("View tasks")
                    Spacer(Modifier.width(8.dp))
                    Icon(Icons.AutoMirrored.Filled.ArrowForward, null, Modifier.size(16.dp))
                }
            }
        }
    }
}

@Composable
private fun ReceiptRow(icon: ImageVector, title: String, kind: String, time: String) {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        Surface(
            shape = CircleShape,
            color = surfacePrimaryInk().copy(alpha = 0.22f),
            border = BorderStroke(1.dp, Color.White.copy(alpha = 0.36f)),
        ) {
            Icon(icon, null, Modifier.padding(9.dp).size(18.dp), tint = surfacePrimaryInk())
        }
        Column {
            Text(title, style = MaterialTheme.typography.titleMedium, color = surfacePrimaryInk())
            Text("$kind · $time", style = MaterialTheme.typography.bodySmall, color = surfaceSecondaryInk())
        }
    }
}

@Composable
internal fun plannerTitle() = MaterialTheme.typography.displaySmall.copy(fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.Light)
