package app.august.nativejournal.ui

import app.august.nativejournal.data.parseJournalInstant

import android.Manifest
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import app.august.nativejournal.JournalUiState
import app.august.nativejournal.data.JournalTask
import app.august.nativejournal.data.TaskSubtask
import app.august.nativejournal.tasks.TaskRuntime
import app.august.nativejournal.tasks.TaskWidget
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.UUID
import kotlin.math.abs

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TasksScreen(
    state: JournalUiState,
    refresh: () -> Unit,
    complete: (JournalTask, Boolean) -> Unit,
    edit: (JournalTask, String, String?) -> Unit,
    add: () -> Unit,
    reminders: (Boolean) -> Unit,
    write: () -> Unit,
    active: Boolean = true,
    toggleSubtask: (JournalTask, String) -> Unit = { _, _ -> },
) {
    var layout by rememberSaveable { mutableStateOf("grid") }
    var searching by rememberSaveable { mutableStateOf(false) }
    var query by rememberSaveable { mutableStateOf("") }
    var filter by rememberSaveable { mutableStateOf("open") }
    var dayFilter by rememberSaveable { mutableStateOf<Long?>(null) }
    var editing by remember { mutableStateOf<JournalTask?>(null) }
    var now by remember { mutableLongStateOf(Instant.now().epochSecond) }
    LaunchedEffect(Unit) { while (true) { delay(60_000); now = Instant.now().epochSecond } }
    val today = Instant.ofEpochSecond(now).atZone(ZoneId.systemDefault()).toLocalDate()
    val finished = state.tasks.count { it.completed }
    val progress by animateFloatAsState(
        if (state.tasks.isEmpty()) 0f else finished.toFloat() / state.tasks.size,
        label = "Task progress",
    )
    val visible = remember(state.tasks, filter, dayFilter, query) {
        state.tasks.filter { task ->
            val matchesStatus = when (filter) {
                "completed" -> task.completed
                "reminders" -> !task.completed && task.kind == "reminder"
                "all" -> true
                else -> !task.completed
            }
            val matchesDay = dayFilter == null || task.dueAt?.let {
                runCatching { parseJournalInstant(it).atZone(ZoneId.systemDefault()).toLocalDate().toEpochDay() }.getOrNull()
            } == dayFilter
            matchesStatus && matchesDay && (
                query.isBlank() ||
                    task.title.contains(query.trim(), ignoreCase = true) ||
                    task.content.contains(query.trim(), ignoreCase = true) ||
                    task.subtasks.any { it.title.contains(query.trim(), ignoreCase = true) }
                )
        }.sortedWith(compareBy({ it.completed }, { it.dueAt ?: "9999" }, { it.createdAt }))
    }
    val primary = surfacePrimaryInk()
    val secondary = surfaceSecondaryInk()
    val accent = surfaceAccentInk()
    val bottomPadding = WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding() + 24.dp

    PullToRefreshBox(
        isRefreshing = state.loadingTasks && state.tasks.isNotEmpty() && !state.preview,
        onRefresh = { if (!state.preview) refresh() },
        modifier = Modifier.fillMaxSize(),
    ) {
        Column(
            Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(start = 18.dp, end = 18.dp, top = 8.dp, bottom = bottomPadding),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Column(Modifier.weight(1f)) {
                    Text("Your tasks", style = plannerTitle(), color = primary)
                    Text(
                        "${state.tasks.size - finished} open · $finished done",
                        style = MaterialTheme.typography.bodyMedium,
                        color = secondary,
                    )
                }
                IconButton(onClick = { searching = !searching; if (!searching) query = "" }) {
                    Icon(
                        if (searching) Icons.Default.Close else Icons.Default.Search,
                        if (searching) "Hide task search" else "Search tasks",
                        tint = primary,
                    )
                }
                IconButton(onClick = refresh, enabled = !state.loadingTasks && !state.preview) {
                    Icon(Icons.Default.Refresh, "Refresh tasks", tint = primary)
                }
                FilledIconButton(
                    onClick = add,
                    colors = IconButtonDefaults.filledIconButtonColors(
                        containerColor = accent,
                        contentColor = MaterialTheme.colorScheme.onPrimary,
                    ),
                    modifier = Modifier.size(44.dp).semantics { contentDescription = "Add task" },
                ) {
                    Icon(Icons.Default.Add, null)
                }
            }

            if (searching) {
                OutlinedTextField(
                    query,
                    { query = it },
                    modifier = Modifier.fillMaxWidth().focusProperties { canFocus = active },
                    singleLine = true,
                    placeholder = { Text("Find a task") },
                    leadingIcon = { Icon(Icons.Default.Search, null) },
                    shape = RoundedCornerShape(999.dp),
                    colors = GlassFieldColors(),
                    trailingIcon = {
                        if (query.isNotEmpty()) IconButton(onClick = { query = "" }) {
                            Icon(Icons.Default.Close, "Clear task search")
                        }
                    },
                )
            }

            SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                listOf("grid" to "Board", "calendar" to "Calendar", "deck" to "Focus").forEachIndexed { index, (value, label) ->
                    SegmentedButton(selected = layout == value, onClick = { layout = value; if (value == "deck") dayFilter = null },
                        shape = SegmentedButtonDefaults.itemShape(index, 3)) { Text(label) }
                }
            }
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(listOf("open" to "To do", "reminders" to "Reminders", "completed" to "Done", "all" to "All")) { (value, label) ->
                    val selectedChip = filter == value
                    FilterChip(
                        selected = selectedChip,
                        onClick = { filter = value },
                        label = { Text(label) },
                        colors = GlassChipColors(),
                        border = glassChipBorder(selectedChip),
                    )
                }
            }

            LinearProgressIndicator(
                progress = { progress },
                color = accent,
                trackColor = surfaceTrackColor(),
                modifier = Modifier.fillMaxWidth().height(4.dp).clip(RoundedCornerShape(4.dp)),
            )

            AnimatedVisibility(state.completedTask != null, enter = expandVertically() + fadeIn(), exit = shrinkVertically() + fadeOut()) {
                CompletionCard(state.completedTask?.title ?: "Another step forward")
            }

            if (state.loadingTasks && state.tasks.isEmpty()) {
                LinearProgressIndicator(Modifier.fillMaxWidth(), color = accent, trackColor = surfaceTrackColor())
            }
            state.tasksError?.let { message ->
                RequestError("Couldn't sync tasks", message, refresh)
            }

            if (layout == "calendar") {
                TaskCalendar(tasks = state.tasks.filter { task ->
                    (filter == "all" || task.completed == (filter == "completed")) && (filter != "reminders" || task.kind == "reminder")
                }, selected = dayFilter, choose = { dayFilter = it })
                Text(dayFilter?.let { LocalDate.ofEpochDay(it).format(DateTimeFormatter.ofPattern("EEEE, MMMM d")) } ?: "All scheduled & undated tasks",
                    color = primary, style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(vertical = 8.dp))
            }
            if (layout == "deck") {
                if (visible.isEmpty() && !state.loadingTasks && state.tasksError == null) {
                    DeckEmptyStage(
                        allCaughtUp = filter == "open" && state.tasks.isNotEmpty() && dayFilter == null && query.isBlank(),
                        hasNoTasks = state.tasks.isEmpty(),
                        onWrite = write,
                    )
                } else if (visible.isNotEmpty()) {
                    SwipeTaskDeck(
                        tasks = visible,
                        updating = state.updatingTasks,
                        now = now,
                        complete = complete,
                        edit = { editing = it },
                        toggleSubtask = toggleSubtask,
                    )
                }
            } else {
                if (dayFilter != null) {
                    TextButton(
                        onClick = { dayFilter = null },
                        colors = ButtonDefaults.textButtonColors(contentColor = accent),
                    ) { Text("Clear date") }
                }
                if (visible.isEmpty() && !state.loadingTasks && state.tasksError == null) {
                    EmptyState(
                        if (dayFilter != null) "Nothing due that day" else if (filter == "completed") "No completed tasks yet" else "Nothing on this list",
                        if (state.tasks.isEmpty()) "Write naturally in your journal. August picks up tasks and reminders when you save."
                        else "Try another filter to see your other tasks.",
                        if (state.tasks.isEmpty()) "Write in journal" else null,
                        write,
                    )
                } else {
                    visible.chunked(if (layout == "calendar") 1 else 2).forEach { pair ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            pair.forEach { task ->
                                PlannerCard(
                                    task = task,
                                    updating = task.id in state.updatingTasks,
                                    now = now,
                                    modifier = Modifier.weight(1f),
                                    complete = complete,
                                ) { editing = task }
                            }
                            if (pair.size == 1 && layout != "calendar") Spacer(Modifier.weight(1f))
                        }
                    }
                }
            }

            if (!state.preview) TaskTools(state, reminders)
        }
    }

    // Keep live edits synced so subtask toggles reflect inside an open Details sheet too.
    val latestEditing = editing?.let { current -> state.tasks.find { it.id == current.id } ?: current }
    latestEditing?.let { task ->
        TaskEditor(
            task = task,
            busy = task.id in state.updatingTasks,
            close = { editing = null },
            save = { title, due, _ ->
                edit(task, title, due)
                editing = null
            },
            toggleSubtask = { stepId -> toggleSubtask(task, stepId) },
        )
    }
}

@Composable
private fun DeckEmptyStage(
    allCaughtUp: Boolean,
    hasNoTasks: Boolean,
    onWrite: () -> Unit,
) {
    val primary = surfacePrimaryInk()
    val secondary = surfaceSecondaryInk()
    GlassCard(Modifier.fillMaxWidth().padding(vertical = 8.dp), shape = RoundedCornerShape(30.dp)) {
        Column(
            Modifier.fillMaxWidth().padding(horizontal = 28.dp, vertical = 64.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text(
                if (allCaughtUp) "Boom!\nYou're up to date." else "Nothing here\nright now.",
                style = MaterialTheme.typography.displaySmall.copy(fontSize = 30.sp, lineHeight = 36.sp, fontWeight = FontWeight.Light),
                color = primary,
                textAlign = TextAlign.Center,
            )
            Text(
                if (hasNoTasks) "Write naturally in your journal. August picks up tasks and reminders automatically."
                else "Every task in this filter is handled.",
                style = MaterialTheme.typography.bodyMedium,
                color = secondary,
                textAlign = TextAlign.Center,
            )
            if (hasNoTasks) {
                Button(
                    onClick = onWrite,
                    shape = RoundedCornerShape(999.dp),
                    colors = glassPillButtonColors(),
                ) { Text("Write in journal", fontWeight = FontWeight.SemiBold) }
            }
        }
    }
}

@Composable
private fun SwipeTaskDeck(
    tasks: List<JournalTask>,
    updating: Set<String>,
    now: Long,
    complete: (JournalTask, Boolean) -> Unit,
    edit: (JournalTask) -> Unit,
    toggleSubtask: (JournalTask, String) -> Unit,
) {
    val density = LocalDensity.current
    val haptics = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val primary = surfacePrimaryInk()
    var skippedIds by remember { mutableStateOf<List<String>>(emptyList()) }

    val ordered = remember(tasks, skippedIds) {
        val visibleIds = tasks.map { it.id }.toSet()
        val validSkips = skippedIds.filter { it in visibleIds }
        val remaining = tasks.filterNot { it.id in validSkips }
        if (remaining.isNotEmpty()) remaining + validSkips.mapNotNull { id -> tasks.find { it.id == id } }
        else tasks
    }
    val topTask = ordered.first()
    val offsetX = remember(topTask.id) { Animatable(0f) }
    val thresholdPx = with(density) { 108.dp.toPx() }
    val flingPx = with(density) { 420.dp.toPx() }
    val stack = ordered.take(3)
    val isTopUpdating = topTask.id in updating

    fun triggerComplete() {
        if (isTopUpdating || offsetX.isRunning) return
        scope.launch {
            haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
            offsetX.animateTo(flingPx, tween(210))
            complete(topTask, !topTask.completed)
        }
    }

    fun triggerNext() {
        if (ordered.size <= 1 || offsetX.isRunning) return
        scope.launch {
            haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
            offsetX.animateTo(-flingPx, tween(210))
            val nextSkipped = (skippedIds.filter { it != topTask.id } + topTask.id)
            skippedIds = if (nextSkipped.size >= tasks.size) emptyList() else nextSkipped
        }
    }

    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Box(
            Modifier.fillMaxWidth().height(312.dp),
            contentAlignment = Alignment.TopCenter,
        ) {
            for (depth in stack.lastIndex downTo 0) {
                val cardTask = stack[depth]
                val isTop = depth == 0
                val cardModifier = if (isTop) {
                    Modifier
                        .fillMaxWidth()
                        .height(288.dp)
                        .graphicsLayer {
                            translationX = offsetX.value
                            rotationZ = (offsetX.value / 28f).coerceIn(-13f, 13f)
                        }
                        .pointerInput(cardTask.id, isTopUpdating, ordered.size) {
                            if (isTopUpdating) return@pointerInput
                            detectHorizontalDragGestures(
                                onDragEnd = {
                                    scope.launch {
                                        when {
                                            offsetX.value > thresholdPx -> {
                                                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                                offsetX.animateTo(flingPx, tween(180))
                                                complete(cardTask, !cardTask.completed)
                                            }
                                            offsetX.value < -thresholdPx && ordered.size > 1 -> {
                                                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                                offsetX.animateTo(-flingPx, tween(180))
                                                val nextSkipped = skippedIds.filter { it != cardTask.id } + cardTask.id
                                                skippedIds = if (nextSkipped.size >= tasks.size) emptyList() else nextSkipped
                                            }
                                            else -> offsetX.animateTo(
                                                0f,
                                                spring(dampingRatio = Spring.DampingRatioMediumBouncy, stiffness = Spring.StiffnessMediumLow),
                                            )
                                        }
                                    }
                                },
                                onDragCancel = {
                                    scope.launch {
                                        offsetX.animateTo(0f, spring(dampingRatio = Spring.DampingRatioMediumBouncy))
                                    }
                                },
                                onHorizontalDrag = { change, dragAmount ->
                                    change.consume()
                                    scope.launch { offsetX.snapTo(offsetX.value + dragAmount) }
                                },
                            )
                        }
                } else {
                    Modifier
                        .fillMaxWidth()
                        .height(288.dp)
                        .graphicsLayer {
                            val dragLift = (abs(offsetX.value) / thresholdPx).coerceIn(0f, 1f)
                            val effectiveDepth = (depth - dragLift).coerceAtLeast(0f)
                            val scale = 1f - effectiveDepth * 0.055f
                            scaleX = scale
                            scaleY = scale
                            translationY = effectiveDepth * 13.dp.toPx()
                            alpha = (1f - effectiveDepth * 0.16f).coerceIn(0.6f, 1f)
                        }
                }

                DeckTaskCard(
                    task = cardTask,
                    depth = depth,
                    now = now,
                    updating = isTop && isTopUpdating,
                    showContent = isTop,
                    modifier = cardModifier,
                    onEdit = { edit(cardTask) },
                    onToggleSubtask = { stepId -> toggleSubtask(cardTask, stepId) },
                )
            }
        }

        // Studio white reference bottom action dock: Edit | Complete | Next
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 8.dp),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            DeckDockAction(
                label = "Edit",
                enabled = !isTopUpdating,
                onClick = { edit(topTask) },
            ) {
                Icon(Icons.Default.Edit, "Edit ${topTask.title}", Modifier.size(20.dp), tint = primary)
            }
            DeckDockAction(
                label = if (topTask.completed) "Reopen" else "Complete",
                enabled = !isTopUpdating,
                onClick = ::triggerComplete,
            ) {
                if (isTopUpdating) {
                    CircularProgressIndicator(Modifier.size(22.dp), strokeWidth = 2.dp, color = StudioBlueAccent)
                } else if (topTask.completed) {
                    Icon(Icons.Default.CheckCircle, "Reopen ${topTask.title}", Modifier.size(24.dp), tint = StudioBlueAccent)
                } else {
                    TaskCircle(topTask.title, tint = primary)
                }
            }
            DeckDockAction(
                label = "Next",
                enabled = ordered.size > 1 && !isTopUpdating,
                onClick = ::triggerNext,
            ) {
                Icon(
                    Icons.AutoMirrored.Filled.ArrowForward,
                    "Next task",
                    Modifier.size(20.dp),
                    tint = if (ordered.size > 1) primary else primary.copy(alpha = 0.32f),
                )
            }
        }
    }
}

@Composable
private fun DeckDockAction(
    label: String,
    enabled: Boolean,
    onClick: () -> Unit,
    icon: @Composable () -> Unit,
) {
    val dark = LocalAugustDark.current
    val secondary = surfaceSecondaryInk()
    val pillColor = if (dark) StudioCardDark else Color.White
    val borderColor = if (dark) StudioBorderDark else StudioBorderLight
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(4.dp),
        modifier = Modifier
            .clip(RoundedCornerShape(18.dp))
            .clickable(
                enabled = enabled,
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onClick,
            )
            .padding(horizontal = 14.dp, vertical = 2.dp),
    ) {
        Surface(
            modifier = Modifier.size(44.dp),
            shape = CircleShape,
            color = pillColor,
            border = BorderStroke(1.dp, borderColor),
            shadowElevation = if (dark) 0.dp else 4.dp,
        ) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                icon()
            }
        }
        Text(
            label,
            style = MaterialTheme.typography.labelMedium,
            color = if (enabled) secondary else secondary.copy(alpha = 0.42f),
        )
    }
}

@Composable
private fun DeckTaskCard(
    task: JournalTask,
    depth: Int,
    now: Long,
    updating: Boolean,
    showContent: Boolean,
    modifier: Modifier = Modifier,
    onEdit: () -> Unit,
    onToggleSubtask: (String) -> Unit,
) {
    val dark = LocalAugustDark.current
    val reminder = task.kind == "reminder"
    val overdue = !reminder && !task.completed &&
        task.dueAt?.let { runCatching { parseJournalInstant(it).epochSecond < now }.getOrDefault(false) } == true
    val shape = RoundedCornerShape(28.dp)
    val cardColor = when {
        dark -> when (depth) {
            0 -> StudioCardDark
            1 -> Color(0xFF171A27)
            else -> Color(0xFF141722)
        }
        else -> when (depth) {
            0 -> Color.White
            1 -> Color(0xFFF8F9FC)
            else -> Color(0xFFF1F3F8)
        }
    }
    val borderColor = if (dark) StudioBorderDark else Color(0xFFE7E9F0)
    val primary = surfacePrimaryInk()
    val secondary = surfaceSecondaryInk()
    val tagPillBg = if (dark) Color(0xFF262C3F) else Color(0xFFF1F3F7)
    val tagPillInk = if (dark) StudioInkSecondaryDark else Color(0xFF4E5568)
    val duePillBg = when {
        overdue && dark -> Color(0xFF4D1D29)
        overdue -> StudioErrorSoft
        dark -> Color(0xFF1B2B4E)
        else -> StudioBlueSoft
    }
    val duePillInk = when {
        overdue && dark -> Color(0xFFFF98A6)
        overdue -> StudioErrorInk
        dark -> Color(0xFF8CBAFF)
        else -> StudioBlueAccent
    }
    val due = task.dueAt?.let { momentDate(it, "MMM d · h:mm a") } ?: if (reminder) "No time set" else "No deadline"

    Surface(
        modifier = modifier,
        shape = shape,
        color = cardColor,
        shadowElevation = if (showContent && !dark) 12.dp else if (!dark) 3.dp else 0.dp,
        border = BorderStroke(1.dp, borderColor),
    ) {
        if (showContent) {
            Column(
                Modifier.fillMaxSize().padding(horizontal = 18.dp, vertical = 15.dp),
                verticalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = tagPillBg,
                    ) {
                        Text(
                            if (reminder) "#reminder" else "#task",
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 4.dp),
                            style = MaterialTheme.typography.labelMedium,
                            color = tagPillInk,
                        )
                    }
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = duePillBg,
                    ) {
                        Text(
                            if (overdue) "Overdue · $due" else due,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                            style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Medium),
                            color = duePillInk,
                        )
                    }
                }

                Column(
                    Modifier.weight(1f).padding(vertical = 6.dp),
                    verticalArrangement = Arrangement.spacedBy(5.dp),
                ) {
                    Text(
                        task.title,
                        style = MaterialTheme.typography.headlineMedium.copy(
                            fontSize = 20.sp,
                            lineHeight = 25.sp,
                            fontWeight = FontWeight.SemiBold,
                        ),
                        color = if (task.completed) primary.copy(alpha = 0.45f) else primary,
                        textDecoration = if (task.completed) TextDecoration.LineThrough else TextDecoration.None,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                    if (task.subtasks.isNotEmpty()) {
                        val doneSteps = task.subtasks.count { it.completed }
                        Text(
                            "Steps · $doneSteps/${task.subtasks.size}",
                            style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                            color = duePillInk,
                        )
                        Column(
                            Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()),
                            verticalArrangement = Arrangement.spacedBy(3.dp),
                        ) {
                            task.subtasks.forEach { step ->
                                SubtaskRow(
                                    subtask = step,
                                    enabled = !updating,
                                    onToggle = { onToggleSubtask(step.id) },
                                )
                            }
                        }
                    } else if (task.content != task.title) {
                        Text(
                            task.content,
                            style = MaterialTheme.typography.bodyMedium,
                            color = secondary,
                            maxLines = 3,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }

                Row(
                    Modifier.fillMaxWidth().heightIn(min = 28.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        if (updating) "Saving…" else "Swipe right to complete · left for next",
                        style = MaterialTheme.typography.labelSmall,
                        color = secondary,
                        modifier = Modifier.weight(1f),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    TextButton(
                        onClick = onEdit,
                        enabled = !updating,
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                        colors = ButtonDefaults.textButtonColors(contentColor = StudioBlueAccent),
                    ) { Text("Details ↗", fontWeight = FontWeight.SemiBold) }
                }
            }
        }
    }
}

@Composable
private fun SubtaskRow(
    subtask: TaskSubtask,
    enabled: Boolean,
    onToggle: () -> Unit,
) {
    val dark = LocalAugustDark.current
    val primary = surfacePrimaryInk()
    val secondary = surfaceSecondaryInk()
    val accent = MaterialTheme.colorScheme.primary
    val haptics = LocalHapticFeedback.current
    val checkBg = if (subtask.completed) accent else Color.Transparent
    val checkBorder = if (subtask.completed) accent else if (dark) Color(0xFF5C647A) else Color(0xFFC4C9D6)

    Row(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .clickable(enabled = enabled) {
                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                onToggle()
            }
            .semantics {
                contentDescription = "${if (subtask.completed) "Reopen" else "Complete"} step ${subtask.title}"
            }
            .padding(vertical = 3.dp, horizontal = 2.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(9.dp),
    ) {
        Box(
            Modifier
                .size(19.dp)
                .clip(CircleShape)
                .background(checkBg, CircleShape)
                .border(1.5.dp, checkBorder, CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            if (subtask.completed) {
                Icon(Icons.Default.Check, contentDescription = null, modifier = Modifier.size(12.dp), tint = MaterialTheme.colorScheme.onPrimary)
            }
        }
        Text(
            text = subtask.title,
            style = MaterialTheme.typography.bodySmall.copy(fontSize = 13.sp, lineHeight = 16.5.sp),
            color = if (subtask.completed) secondary else primary,
            textDecoration = if (subtask.completed) TextDecoration.LineThrough else TextDecoration.None,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun PlannerWeek(today: LocalDate, selected: Long?, choose: (Long) -> Unit) {
    val days = remember(today) { (-1L..5L).map(today::plusDays) }
    val dark = LocalAugustDark.current
    val primary = surfacePrimaryInk()
    LazyRow(horizontalArrangement = Arrangement.spacedBy(7.dp)) {
        items(days, key = { it.toEpochDay() }) { date ->
            val active = date.toEpochDay() == selected
            Surface(
                onClick = { choose(date.toEpochDay()) },
                shape = RoundedCornerShape(17.dp),
                color = if (active) MaterialTheme.colorScheme.primary else if (dark) StudioCardDark else Color.White,
                contentColor = if (active) MaterialTheme.colorScheme.onPrimary else primary,
                border = BorderStroke(1.dp, if (active) Color.Transparent else surfaceDividerColor()),
                modifier = Modifier.widthIn(min = 46.dp).semantics {
                    contentDescription = date.format(DateTimeFormatter.ofPattern("EEEE, MMMM d"))
                },
            ) {
                Column(
                    Modifier.padding(horizontal = 6.dp, vertical = 9.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    Text(date.format(DateTimeFormatter.ofPattern("EEE")), style = MaterialTheme.typography.labelSmall)
                    Text(date.dayOfMonth.toString(), style = MaterialTheme.typography.titleMedium)
                    Box(
                        Modifier.size(4.dp).clip(RoundedCornerShape(2.dp))
                            .background(if (date == today) LocalContentColor.current else Color.Transparent)
                    )
                }
            }
        }
    }
}

@Composable
private fun PlannerCard(
    task: JournalTask,
    updating: Boolean,
    now: Long,
    modifier: Modifier,
    complete: (JournalTask, Boolean) -> Unit,
    edit: () -> Unit,
) {
    val haptics = LocalHapticFeedback.current
    val reminder = task.kind == "reminder"
    val overdue = !reminder && !task.completed &&
        task.dueAt?.let { runCatching { parseJournalInstant(it).epochSecond < now }.getOrDefault(false) } == true
    val primary = surfacePrimaryInk()
    val secondary = surfaceSecondaryInk()
    val accent = MaterialTheme.colorScheme.primary
    GlassCard(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(22.dp),
        tintColor = if (overdue) MaterialTheme.colorScheme.errorContainer else null,
    ) {
        Column(Modifier.fillMaxWidth().padding(15.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(
                if (reminder) "Reminder" else "Task",
                style = MaterialTheme.typography.labelLarge,
                color = accent,
            )
            Text(
                task.title,
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                color = if (task.completed) primary.copy(alpha = 0.55f) else primary,
                textDecoration = if (task.completed) TextDecoration.LineThrough else TextDecoration.None,
                maxLines = 3,
                overflow = TextOverflow.Ellipsis,
            )
            if (task.subtasks.isNotEmpty()) {
                val doneSteps = task.subtasks.count { it.completed }
                Text(
                    "$doneSteps/${task.subtasks.size} steps done",
                    style = MaterialTheme.typography.labelSmall,
                    color = accent,
                )
            }
            val due = task.dueAt?.let { momentDate(it, "MMM d · h:mm a") } ?: if (reminder) "No time set" else "No deadline"
            Text(
                if (overdue) "Overdue · $due" else due,
                style = MaterialTheme.typography.labelMedium,
                color = if (overdue) MaterialTheme.colorScheme.error else secondary,
            )
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                FilledTonalIconButton(
                    onClick = {
                        haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        complete(task, !task.completed)
                    },
                    enabled = !updating,
                    colors = IconButtonDefaults.filledTonalIconButtonColors(
                        containerColor = if (task.completed) accent else MaterialTheme.colorScheme.secondaryContainer,
                        contentColor = if (task.completed) MaterialTheme.colorScheme.onPrimary else accent,
                    ),
                ) {
                    AnimatedContent(targetState = task.completed, label = "Task check") { done ->
                        if (updating) CircularProgressIndicator(Modifier.size(22.dp), strokeWidth = 2.dp, color = accent)
                        else if (done) Icon(Icons.Default.CheckCircle, "Reopen ${task.title}", tint = MaterialTheme.colorScheme.onPrimary)
                        else TaskCircle(task.title, tint = accent)
                    }
                }
                IconButton(onClick = edit, enabled = !updating) {
                    Icon(Icons.Default.Edit, "Edit ${task.title}", Modifier.size(18.dp), tint = secondary)
                }
            }
        }
    }
}

@Composable
private fun TaskCircle(title: String, tint: Color = StudioInkPrimary) {
    Canvas(Modifier.size(26.dp).semantics { contentDescription = "Complete $title" }) {
        drawCircle(tint, radius = size.minDimension / 2 - 2.dp.toPx(), style = Stroke(2.dp.toPx()))
    }
}

@Composable
private fun GridIcon(tint: Color = StudioInkPrimary) {
    Canvas(Modifier.size(20.dp)) {
        for (x in 0..1) for (y in 0..1) {
            drawRoundRect(
                tint,
                Offset(x * size.width * .56f, y * size.height * .56f),
                Size(size.width * .4f, size.height * .4f),
                CornerRadius(3.dp.toPx()),
            )
        }
    }
}

@Composable
private fun TaskTools(state: JournalUiState, reminders: (Boolean) -> Unit) {
    val context = LocalContext.current
    var allowed by remember { mutableStateOf(TaskRuntime.canNotify(context)) }
    var expanded by rememberSaveable { mutableStateOf(false) }
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    DisposableEffect(lifecycle) {
        val observer = LifecycleEventObserver { _, event -> if (event == Lifecycle.Event.ON_RESUME) allowed = TaskRuntime.canNotify(context) }
        lifecycle.addObserver(observer); onDispose { lifecycle.removeObserver(observer) }
    }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        allowed = TaskRuntime.canNotify(context)
        if (granted && allowed) { reminders(true); TaskRuntime.update(context, state.device.copy(taskRemindersEnabled = true)) }
    }
    val primary = surfacePrimaryInk()
    val secondary = surfaceSecondaryInk()
    val accent = surfaceAccentInk()
    GlassCard(Modifier.fillMaxWidth(), shape = RoundedCornerShape(22.dp)) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            TextButton(
                onClick = { expanded = !expanded },
                modifier = Modifier.fillMaxWidth(),
                colors = ButtonDefaults.textButtonColors(contentColor = primary),
            ) {
                Icon(Icons.Default.Notifications, null, Modifier.size(18.dp), tint = accent); Spacer(Modifier.width(8.dp))
                Text("Reminders & widget", Modifier.weight(1f))
                Text(if (expanded) "Hide" else if (allowed && state.device.taskRemindersEnabled) "On" else "Set up", style = MaterialTheme.typography.labelMedium, color = accent)
            }
            if (expanded) {
                Text("Phone alerts and Google Calendar are separate. Open a dated task's details and choose Add to calendar to save an event in your Google calendar.", style = MaterialTheme.typography.bodySmall, color = secondary)
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Column(Modifier.weight(1f)) {
                        Text("Deadline reminders", style = MaterialTheme.typography.titleSmall, color = primary)
                        Text(
                            if (allowed) "Reminders at their set time. Task alerts one day and one hour before deadlines."
                            else "Enable notifications for tasks and reminders.",
                            style = MaterialTheme.typography.bodySmall,
                            color = secondary,
                        )
                    }
                    if (allowed) Switch(checked = state.device.taskRemindersEnabled, onCheckedChange = reminders)
                    else TextButton(
                        onClick = {
                            if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) permission.launch(Manifest.permission.POST_NOTIFICATIONS)
                            else context.startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName))
                        },
                        colors = ButtonDefaults.textButtonColors(contentColor = accent),
                    ) { Text("Enable") }
                }
                TextButton(
                    onClick = {
                        val manager = AppWidgetManager.getInstance(context)
                        if (manager.isRequestPinAppWidgetSupported) manager.requestPinAppWidget(ComponentName(context, TaskWidget::class.java), null, null)
                        else Toast.makeText(context, "Long press your home screen, choose Widgets, then August Tasks.", Toast.LENGTH_LONG).show()
                    },
                    colors = ButtonDefaults.textButtonColors(contentColor = accent),
                ) { Icon(Icons.Default.Add, null, Modifier.size(18.dp)); Spacer(Modifier.width(8.dp)); Text("Add home-screen widget") }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun TaskEditor(
    task: JournalTask? = null,
    busy: Boolean = false,
    saveError: String? = null,
    close: () -> Unit,
    toggleSubtask: ((String) -> Unit)? = null,
    save: (String, String?, String) -> Unit,
) {
    ModalBottomSheet(
        onDismissRequest = close,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = MaterialTheme.colorScheme.surface,
        contentColor = MaterialTheme.colorScheme.onSurface,
    ) {
        TaskForm(task, busy, saveError, close = close, toggleSubtask = toggleSubtask, save = save)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun TaskForm(
    task: JournalTask? = null,
    busy: Boolean = false,
    saveError: String? = null,
    autoFocus: Boolean = false,
    close: () -> Unit,
    toggleSubtask: ((String) -> Unit)? = null,
    save: (String, String?, String) -> Unit,
) {
    val retryKey = rememberSaveable(task?.id) { UUID.randomUUID().toString() }
    var title by rememberSaveable(task?.id) { mutableStateOf(task?.title.orEmpty()) }
    val original = remember(task?.id) { task?.dueAt?.let { runCatching { parseJournalInstant(it).atZone(ZoneId.systemDefault()) }.getOrNull() } }
    var dateValue by rememberSaveable(task?.id) { mutableStateOf(original?.toLocalDate()?.toEpochDay()) }
    var minutes by rememberSaveable(task?.id) { mutableIntStateOf(original?.toLocalTime()?.let { it.hour * 60 + it.minute } ?: 540) }
    val day = dateValue?.let(LocalDate::ofEpochDay)
    val time = LocalTime.of(minutes / 60, minutes % 60)
    var showDate by remember { mutableStateOf(false) }
    var showTime by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val focus = remember { FocusRequester() }
    val context = LocalContext.current
    val primary = surfacePrimaryInk()
    val secondary = surfaceSecondaryInk()
    LaunchedEffect(autoFocus) { if (autoFocus) focus.requestFocus() }
    Column(
        Modifier.fillMaxWidth().imePadding().verticalScroll(rememberScrollState()).padding(horizontal = 24.dp, vertical = 22.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(if (task == null) "New task" else "Edit task", Modifier.weight(1f), style = MaterialTheme.typography.displaySmall, color = primary)
            IconButton(onClick = close, enabled = !busy) { Icon(Icons.Default.Close, "Close task form", tint = primary) }
        }
        OutlinedTextField(
            title,
            { title = it.take(140); error = null },
            enabled = !busy,
            singleLine = true,
            label = { Text("Task title") },
            placeholder = { Text("What needs doing?") },
            colors = GlassFieldColors(),
            shape = RoundedCornerShape(18.dp),
            modifier = Modifier.fillMaxWidth().focusRequester(focus),
        )
        if (task != null && task.content.isNotBlank() && task.content != task.title) {
            Text(task.content, style = MaterialTheme.typography.bodySmall, color = secondary)
        }
        if (task != null && task.subtasks.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Subtasks", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
                task.subtasks.forEach { step ->
                    SubtaskRow(
                        subtask = step,
                        enabled = !busy && toggleSubtask != null,
                        onToggle = { toggleSubtask?.invoke(step.id) },
                    )
                }
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedButton(
                onClick = { showDate = true },
                enabled = !busy,
                shape = RoundedCornerShape(999.dp),
                border = BorderStroke(1.dp, surfaceDividerColor()),
                colors = ButtonDefaults.outlinedButtonColors(contentColor = primary),
            ) { Text(day?.toString() ?: "Add deadline") }
            if (day != null) {
                OutlinedButton(
                    onClick = { showTime = true },
                    enabled = !busy,
                    shape = RoundedCornerShape(999.dp),
                    border = BorderStroke(1.dp, surfaceDividerColor()),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = primary),
                ) { Text(time.toString()) }
                IconButton(onClick = { dateValue = null }, enabled = !busy) { Icon(Icons.Default.Close, "Remove deadline", tint = primary) }
            }
        }
        if (task != null && !task.completed && task.dueAt != null) {
            TextButton(enabled = !busy && title == task.title && day == original?.toLocalDate() && time.hour == original?.hour && time.minute == original?.minute,
                onClick = { app.august.nativejournal.data.taskCalendarEntry(task.title, task.content, task.dueAt)?.let { openCalendarEntry(context, it) } }) {
                Icon(Icons.Default.DateRange, null, Modifier.size(18.dp)); Spacer(Modifier.width(8.dp)); Text("Add to calendar")
            }
            Text("Save changes first. In Calendar, choose your Google account and notification, then save the event.", style = MaterialTheme.typography.bodySmall, color = secondary)
        }
        (error ?: saveError)?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium) }
        Button(
            enabled = !busy && title.isNotBlank(),
            colors = glassPillButtonColors(),
            shape = RoundedCornerShape(999.dp),
            modifier = Modifier.fillMaxWidth().height(54.dp),
            onClick = {
                val local = day?.atTime(time)
                if (local != null && ZoneId.systemDefault().rules.getValidOffsets(local).isEmpty()) {
                    error = "That time does not exist locally. Choose another time."
                } else save(title.trim(), local?.atZone(ZoneId.systemDefault())?.toInstant()?.toString(), retryKey)
            },
        ) { Text(if (busy) "Saving…" else if (task == null) "Add task" else "Save task", fontWeight = FontWeight.SemiBold) }
    }
    if (showDate) {
        val picker = rememberDatePickerState(initialSelectedDateMillis = (day ?: LocalDate.now()).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli())
        DatePickerDialog(
            onDismissRequest = { showDate = false },
            confirmButton = {
                TextButton(onClick = {
                    picker.selectedDateMillis?.let { dateValue = Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate().toEpochDay() }
                    showDate = false
                }) { Text("Choose date") }
            },
            dismissButton = { TextButton(onClick = { showDate = false }) { Text("Cancel") } },
        ) { DatePicker(picker) }
    }
    if (showTime) {
        val picker = rememberTimePickerState(initialHour = time.hour, initialMinute = time.minute)
        AlertDialog(
            onDismissRequest = { showTime = false },
            title = { Text("Choose a time") },
            text = { TimeInput(picker) },
            confirmButton = { TextButton(onClick = { minutes = picker.hour * 60 + picker.minute; showTime = false }) { Text("Choose time") } },
            dismissButton = { TextButton(onClick = { showTime = false }) { Text("Cancel") } },
        )
    }
}
