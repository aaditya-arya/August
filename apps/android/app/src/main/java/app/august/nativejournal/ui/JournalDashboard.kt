package app.august.nativejournal.ui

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
    val today = remember { LocalDate.now() }
    val totalTasks = state.tasks.size
    val done = state.tasks.count { it.completed }
    val open = totalTasks - done
    val reminders = state.tasks.count { !it.completed && it.kind == "reminder" }
    val palette = MaterialTheme.colorScheme
    val focus = LocalFocusManager.current
    val keyboard = LocalSoftwareKeyboardController.current

    val greetingPrefix = when (LocalTime.now().hour) {
        in 5..11 -> "Good morning,"
        in 12..16 -> "Good afternoon,"
        else -> "Good evening,"
    }
    val userName = remember(state.device.session?.user?.email, state.preview) {
        if (state.preview) "there"
        else state.device.session?.user?.email
            ?.substringBefore('@')
            ?.split('.', '_', '-')
            ?.firstOrNull { it.isNotBlank() }
            ?.replaceFirstChar { it.uppercase() }
            ?: "there"
    }

    val strongInk = Color.White
    val mutedInk = Color.White.copy(alpha = 0.62f)

    val dateLine = remember(today) {
        buildAnnotatedString {
            withStyle(SpanStyle(color = strongInk, fontWeight = FontWeight.Bold)) {
                append(today.format(DateTimeFormatter.ofPattern("EEE,")))
            }
            withStyle(SpanStyle(color = mutedInk, fontWeight = FontWeight.SemiBold)) {
                append(today.format(DateTimeFormatter.ofPattern(" MMM d")))
            }
        }
    }

    val editorialParagraph = remember(greetingPrefix, userName, open, reminders) {
        buildAnnotatedString {
            withStyle(SpanStyle(color = strongInk, fontWeight = FontWeight.Bold)) {
                append("$greetingPrefix ")
            }
            withStyle(SpanStyle(color = mutedInk, fontWeight = FontWeight.SemiBold)) {
                append("$userName!\n")
            }
            if (open > 0) {
                withStyle(SpanStyle(color = mutedInk, fontWeight = FontWeight.Medium)) {
                    append("You have ")
                }
                appendInlineContent("taskIcon", "[tasks]")
                withStyle(SpanStyle(color = strongInk, fontWeight = FontWeight.Bold)) {
                    append(" $open ${if (open == 1) "task" else "tasks"}")
                }
                withStyle(SpanStyle(color = mutedInk, fontWeight = FontWeight.Medium)) {
                    append(" planned")
                }
                if (reminders > 0) {
                    withStyle(SpanStyle(color = mutedInk, fontWeight = FontWeight.Medium)) {
                        append(", including ")
                    }
                    appendInlineContent("bellIcon", "[reminders]")
                    withStyle(SpanStyle(color = strongInk, fontWeight = FontWeight.Bold)) {
                        append(" $reminders ${if (reminders == 1) "reminder" else "reminders"}")
                    }
                }
                withStyle(SpanStyle(color = mutedInk, fontWeight = FontWeight.Medium)) {
                    append(". Ready to write? ")
                }
                appendInlineContent("sparkIcon", "[spark]")
            } else {
                withStyle(SpanStyle(color = mutedInk, fontWeight = FontWeight.Medium)) {
                    append("Your board is ")
                }
                withStyle(SpanStyle(color = strongInk, fontWeight = FontWeight.Bold)) {
                    append("clear")
                }
                withStyle(SpanStyle(color = mutedInk, fontWeight = FontWeight.Medium)) {
                    append(" today. ")
                }
                withStyle(SpanStyle(color = strongInk, fontWeight = FontWeight.Bold)) {
                    append("What stayed with you? ")
                }
                appendInlineContent("sparkIcon", "[spark]")
            }
        }
    }

    val inlineIcons = remember {
        mapOf(
            "taskIcon" to InlineTextContent(
                Placeholder(width = 24.sp, height = 24.sp, placeholderVerticalAlign = PlaceholderVerticalAlign.Center)
            ) {
                Canvas(Modifier.fillMaxSize().padding(2.dp)) {
                    val stroke = Stroke(width = 1.7.dp.toPx(), cap = StrokeCap.Round)
                    drawRoundRect(
                        color = Color.White,
                        topLeft = Offset(size.width * 0.14f, size.height * 0.12f),
                        size = Size(size.width * 0.72f, size.height * 0.76f),
                        cornerRadius = CornerRadius(4.dp.toPx(), 4.dp.toPx()),
                        style = stroke,
                    )
                    drawPath(
                        Path().apply {
                            moveTo(size.width * 0.32f, size.height * 0.52f)
                            lineTo(size.width * 0.45f, size.height * 0.65f)
                            lineTo(size.width * 0.70f, size.height * 0.36f)
                        },
                        color = Color.White,
                        style = stroke,
                    )
                }
            },
            "bellIcon" to InlineTextContent(
                Placeholder(width = 24.sp, height = 24.sp, placeholderVerticalAlign = PlaceholderVerticalAlign.Center)
            ) {
                Icon(Icons.Default.Notifications, contentDescription = null, tint = Color.White, modifier = Modifier.fillMaxSize().padding(2.dp))
            },
            "sparkIcon" to InlineTextContent(
                Placeholder(width = 24.sp, height = 24.sp, placeholderVerticalAlign = PlaceholderVerticalAlign.Center)
            ) {
                Canvas(Modifier.fillMaxSize().padding(2.dp)) {
                    drawSparkle(Offset(size.width * 0.5f, size.height * 0.5f), size.minDimension * 0.45f, Color.White)
                }
            },
        )
    }

    val metaLine = remember(state.moments.size, open, done) {
        buildAnnotatedString {
            withStyle(SpanStyle(color = mutedInk)) { append("Moments: ") }
            withStyle(SpanStyle(color = strongInk, fontWeight = FontWeight.SemiBold)) { append("${state.moments.size}") }
            withStyle(SpanStyle(color = mutedInk)) { append("    Open: ") }
            withStyle(SpanStyle(color = strongInk, fontWeight = FontWeight.SemiBold)) { append("$open") }
            withStyle(SpanStyle(color = mutedInk)) { append("    Done: ") }
            withStyle(SpanStyle(color = strongInk, fontWeight = FontWeight.SemiBold)) { append("$done") }
        }
    }

    Column(Modifier.fillMaxWidth().padding(top = 6.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Text(
            text = dateLine,
            style = MaterialTheme.typography.titleLarge.copy(fontSize = 21.sp, letterSpacing = (-0.3).sp),
        )
        Text(
            text = editorialParagraph,
            inlineContent = inlineIcons,
            style = MaterialTheme.typography.headlineMedium.copy(
                fontSize = 27.sp,
                lineHeight = 35.sp,
                letterSpacing = (-0.6).sp,
            ),
            modifier = if (open > 0) Modifier.clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = openTasks,
            ) else Modifier,
        )
        Text(
            text = metaLine,
            style = MaterialTheme.typography.bodyMedium.copy(fontSize = 14.sp),
        )

        // Direct inline sparkling writing surface — no gate button!
        WritingEditor(state.draft, state.draftRevision, enabled = !state.saving, edit = edit)

        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("• Plans", style = MaterialTheme.typography.labelSmall, color = palette.secondary)
                Text("• Events", style = MaterialTheme.typography.labelSmall, color = palette.tertiary)
                Text("• Reflections", style = MaterialTheme.typography.labelSmall, color = Color.White)
            }
            if (!state.preview) {
                Text(
                    if (!state.draftStored) "Saving draft…" else "Auto-files when you leave",
                    style = MaterialTheme.typography.labelSmall,
                    color = Color.White.copy(alpha = 0.72f),
                )
            }
        }

        Button(
            onClick = { focus.clearFocus(force = true); keyboard?.hide(); save() },
            enabled = state.draft.isNotBlank() && !state.saving,
            colors = glassPillButtonColors(),
            shape = RoundedCornerShape(999.dp),
            modifier = Modifier.fillMaxWidth().height(50.dp),
        ) {
            if (state.saving) {
                CircularProgressIndicator(Modifier.size(18.dp), color = GlassInkDark, strokeWidth = 2.dp)
                Spacer(Modifier.width(10.dp))
            }
            Text(if (state.saving) "Saving your moment…" else "Save moment", fontWeight = FontWeight.SemiBold)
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
                IconButton(onClick = dismiss) { Icon(Icons.Default.Check, "Dismiss save summary", tint = Color.White) }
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
