package app.august.nativejournal.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.august.nativejournal.JournalUiState
import app.august.nativejournal.data.SaveResponse
import app.august.nativejournal.tasks.TaskRuntime
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.format.DateTimeFormatter
import kotlin.math.roundToInt

@Composable
internal fun JournalDashboard(
    state: JournalUiState,
    write: () -> Unit,
    openTasks: () -> Unit,
    openReview: () -> Unit = {},
) {
    val today = LocalDate.now()
    val totalTasks = state.tasks.size
    val done = state.tasks.count { it.completed }
    val open = totalTasks - done
    val greeting = when (LocalTime.now().hour) {
        in 5..11 -> "Good morning"
        in 12..16 -> "Good afternoon"
        else -> "Good evening"
    }
    val heroNumber = when {
        totalTasks > 0 && done > 0 -> "${((done * 100f) / totalTasks).roundToInt()}%"
        totalTasks > 0 -> "$open"
        else -> "${state.moments.size}"
    }
    val heroSubtitle = when {
        totalTasks > 0 && open == 0 -> "All plans clear"
        totalTasks > 0 && done > 0 -> "$open open ${if (open == 1) "plan" else "plans"}"
        totalTasks > 0 -> "open ${if (open == 1) "plan" else "plans"}"
        else -> "${if (state.moments.size == 1) "moment" else "moments"} kept"
    }
    val orbProgress = when {
        totalTasks > 0 -> (done.toFloat() / totalTasks.toFloat()).coerceAtLeast(0.18f)
        else -> (state.moments.size.coerceAtMost(10) / 10f).coerceAtLeast(0.28f)
    }
    val taskSpark = remember(state.tasks) {
        if (totalTasks == 0) listOf(0.28f, 0.42f, 0.36f, 0.62f, 0.50f, 0.72f)
        else listOf(0.32f, 0.54f, 0.44f, 0.68f, (done.toFloat() / totalTasks.coerceAtLeast(1)).coerceIn(0.2f, 0.9f), 0.80f)
    }
    val momentBars = remember(state.moments) {
        if (state.moments.isEmpty()) listOf(0.4f, 0.65f, 0.38f, 0.82f, 0.56f, 0.45f, 0.72f)
        else state.moments.take(7).mapIndexed { i, m ->
            ((m.content.length % 70) / 80f + 0.25f + (i % 2) * 0.1f).coerceIn(0.22f, 0.95f)
        }
    }

    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(18.dp)) {
        // Pure-light animated orbital aura centerpiece
        Box(
            Modifier.fillMaxWidth().padding(top = 6.dp),
            contentAlignment = Alignment.Center,
        ) {
            LuminousOrbitalAura(
                progress = orbProgress,
                modifier = Modifier.size(272.dp),
                orbSize = 152.dp,
                showLabels = true,
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                    modifier = Modifier.padding(12.dp),
                ) {
                    Text(
                        heroNumber,
                        style = MaterialTheme.typography.displayMedium.copy(
                            fontSize = 42.sp,
                            fontWeight = FontWeight.Light,
                            letterSpacing = (-1.2).sp,
                        ),
                        color = Color.White,
                        textAlign = TextAlign.Center,
                    )
                    Text(
                        heroSubtitle,
                        style = MaterialTheme.typography.labelMedium,
                        color = Color.White.copy(alpha = 0.86f),
                        textAlign = TextAlign.Center,
                        maxLines = 2,
                    )
                }
            }
        }

        // Daily reflection insight + signature white pill CTA
        GlassCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(22.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    "${today.format(DateTimeFormatter.ofPattern("EEE, MMM d"))} · $greeting",
                    style = MaterialTheme.typography.labelMedium,
                    color = Color.White.copy(alpha = 0.78f),
                )
                Text(
                    if (state.draft.isBlank()) "A moment,\njust for you." else "Pick up\nyour thought.",
                    style = MaterialTheme.typography.displaySmall.copy(fontWeight = FontWeight.Light),
                    color = Color.White,
                )
                Text(
                    if (open == 0) "Let your thoughts settle here. One sentence is enough."
                    else "You have $open open ${if (open == 1) "plan" else "plans"}. Make a little room for yourself, too.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = Color.White.copy(alpha = 0.84f),
                )
                Button(
                    onClick = write,
                    shape = RoundedCornerShape(999.dp),
                    colors = glassPillButtonColors(),
                    modifier = Modifier.fillMaxWidth().height(52.dp).semantics { contentDescription = "Write a moment" },
                ) {
                    Text(if (state.draft.isBlank()) "Start writing" else "Continue draft", fontWeight = FontWeight.SemiBold)
                    Spacer(Modifier.width(10.dp))
                    Icon(Icons.AutoMirrored.Filled.ArrowForward, null, Modifier.size(18.dp))
                }
            }
        }

        // 2-Column Frosted Glass Bento Grid with spring-press feedback & animated charts
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            GlassCard(
                modifier = Modifier.weight(1f),
                shape = RoundedCornerShape(24.dp),
                onClick = openTasks,
            ) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Open plans", style = MaterialTheme.typography.labelMedium, color = Color.White.copy(alpha = 0.80f))
                    Text(
                        "$open",
                        style = MaterialTheme.typography.headlineMedium.copy(fontSize = 30.sp, fontWeight = FontWeight.Light),
                        color = Color.White,
                    )
                    AugustSparkline(taskSpark, Modifier.fillMaxWidth().height(46.dp))
                    Text(
                        "$done completed",
                        style = MaterialTheme.typography.labelSmall,
                        color = Color.White.copy(alpha = 0.72f),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
            GlassCard(
                modifier = Modifier.weight(1f),
                shape = RoundedCornerShape(24.dp),
                onClick = openReview,
            ) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Moments", style = MaterialTheme.typography.labelMedium, color = Color.White.copy(alpha = 0.80f))
                    Text(
                        "${state.moments.size}",
                        style = MaterialTheme.typography.headlineMedium.copy(fontSize = 30.sp, fontWeight = FontWeight.Light),
                        color = Color.White,
                    )
                    AugustTimelineBars(momentBars, Modifier.fillMaxWidth().height(46.dp))
                    Text(
                        "Recent rhythm",
                        style = MaterialTheme.typography.labelSmall,
                        color = Color.White.copy(alpha = 0.72f),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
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
    GlassCard(Modifier.fillMaxWidth()) {
        Column(
            Modifier.padding(start = 20.dp, end = 12.dp, top = 14.dp, bottom = 18.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Saved from your note", Modifier.weight(1f), style = MaterialTheme.typography.titleLarge, color = Color.White)
                IconButton(onClick = dismiss) { Icon(Icons.Default.Close, "Dismiss save summary", tint = Color.White) }
            }
            Text(
                "${receipt.extractedCount} saved ${if (receipt.extractedCount == 1) "moment" else "moments"}",
                color = Color.White.copy(alpha = 0.82f),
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
                if (event.calendarSynced) Text("Added to Google Calendar", style = MaterialTheme.typography.labelMedium, color = Color.White.copy(alpha = 0.85f))
            }
            if (tasks.size > 5 || events.size > 3) {
                Text(
                    "Showing ${minOf(tasks.size, 5) + minOf(events.size, 3)} of ${tasks.size + events.size} actions.",
                    style = MaterialTheme.typography.labelMedium,
                    color = Color.White.copy(alpha = 0.80f),
                )
            }
            if (notificationsOff) {
                Text("Phone alerts are off. Turn them on in Tasks.", style = MaterialTheme.typography.bodySmall, color = Color.White.copy(alpha = 0.80f))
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
            color = Color.White.copy(alpha = 0.22f),
            border = BorderStroke(1.dp, Color.White.copy(alpha = 0.36f)),
        ) {
            Icon(icon, null, Modifier.padding(9.dp).size(18.dp), tint = Color.White)
        }
        Column {
            Text(title, style = MaterialTheme.typography.titleMedium, color = Color.White)
            Text("$kind · $time", style = MaterialTheme.typography.bodySmall, color = Color.White.copy(alpha = 0.78f))
        }
    }
}

@Composable
internal fun plannerTitle() = MaterialTheme.typography.displaySmall.copy(fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.Light)
