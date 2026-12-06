package app.august.nativejournal.ui

import android.content.Intent
import androidx.activity.compose.BackHandler
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.focusGroup
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.net.toUri
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import app.august.nativejournal.AppUpdateViewModel
import app.august.nativejournal.Destination
import app.august.nativejournal.JournalUiState
import app.august.nativejournal.JournalViewModel
import app.august.nativejournal.UpdatePhase
import app.august.nativejournal.data.Moment
import app.august.nativejournal.data.PassageKind
import app.august.nativejournal.data.SaveResponse
import app.august.nativejournal.data.accountKey
import app.august.nativejournal.data.writingPassages
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlin.math.abs

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AugustApp(model: JournalViewModel) {
    val state by model.state.collectAsStateWithLifecycle()
    val updater: AppUpdateViewModel = viewModel()
    val updateState by updater.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val snackbar = remember { SnackbarHostState() }
    val haptics = LocalHapticFeedback.current
    val focus = LocalFocusManager.current
    val keyboard = LocalSoftwareKeyboardController.current
    var selectedMoment by remember { mutableStateOf<Moment?>(null) }
    val account = state.device.accountKey()
    LaunchedEffect(account, state.preview) { selectedMoment = null }
    LaunchedEffect(account, state.preview) {
        if (account != null && !state.preview) {
            updater.resumeDownload()
            updater.checkSilently()
        }
    }
    LaunchedEffect(state.message) { state.message?.let { snackbar.showSnackbar(it); model.consumeMessage() } }
    LaunchedEffect(state.completedTask) {
        state.completedTask?.let { task ->
            haptics.performHapticFeedback(HapticFeedbackType.LongPress)
            if (snackbar.showSnackbar("One more thing, done.", actionLabel = "Undo") == SnackbarResult.ActionPerformed) {
                model.completeTask(task, false)
            }
            model.clearTaskNotice()
        }
    }

    AugustTheme(state.device.appearance) {
        AugustBackdrop {
            Surface(Modifier.fillMaxSize(), color = Color.Transparent) {
                when {
                    state.booting -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = Color.White)
                    }
                    state.device.session == null && !state.preview -> WelcomeScreen(
                        state = state,
                        addressChanged = model::connectionEdited,
                        checkConnection = model::checkConnection,
                        signIn = { address ->
                            model.signIn(address) { url ->
                                CustomTabsIntent.Builder().build().launchUrl(context, url.toUri())
                            }
                        },
                        preview = model::preview,
                    )
                    else -> key(account, state.preview) {
                        val tabs = rememberSaveableStateHolder()
                        val writing = state.destination == Destination.Write
                        val pages = remember {
                            listOf(
                                Destination.Moments,
                                Destination.Tasks,
                                Destination.Review,
                                Destination.Graph,
                                Destination.Settings,
                            )
                        }
                        val pager = rememberPagerState(
                            initialPage = pages.indexOf(state.destination).coerceAtLeast(0),
                            pageCount = { pages.size },
                        )
                        val canSwipe by remember(writing) { derivedStateOf { !writing && pager.currentPage != 3 } }
                        var arrivedTab by remember { mutableStateOf<Destination?>(null) }
                        val updateReady = updateState.phase == UpdatePhase.Available || updateState.phase == UpdatePhase.Ready
                        LaunchedEffect(state.destination) {
                            focus.clearFocus(force = true)
                            keyboard?.hide()
                            val index = pages.indexOf(state.destination)
                            if (index >= 0 && pager.currentPage != index) {
                                pager.animateScrollToPage(index, animationSpec = spring(stiffness = Spring.StiffnessMediumLow))
                            }
                        }
                        LaunchedEffect(pager) {
                            snapshotFlow { pager.settledPage }.drop(1).distinctUntilChanged().collect { index ->
                                val destination = model.state.value.destination
                                if (destination != Destination.Write && pages[index] != destination) model.navigate(pages[index])
                            }
                        }
                        BackHandler(state.destination != Destination.Moments) {
                            focus.clearFocus(force = true)
                            keyboard?.hide()
                            model.navigate(Destination.Moments)
                        }
                        Box(Modifier.fillMaxSize()) {
                            Scaffold(
                                containerColor = Color.Transparent,
                                contentWindowInsets = WindowInsets(0, 0, 0, 0),
                                topBar = {
                                    AugustTopBar(
                                        state = state,
                                        writing = writing,
                                        pagerOffset = pager.currentPage + pager.currentPageOffsetFraction,
                                        arrivedTab = arrivedTab,
                                        updateReady = updateReady,
                                        onBack = {
                                            focus.clearFocus(force = true)
                                            keyboard?.hide()
                                            haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                            model.navigate(Destination.Moments)
                                        },
                                        onRefreshMoments = {
                                            haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                            model.refreshMoments(force = true)
                                        },
                                        navigate = model::navigate,
                                    )
                                },
                                snackbarHost = {
                                    SnackbarHost(snackbar, modifier = Modifier.navigationBarsPadding()) { data ->
                                        Snackbar(
                                            snackbarData = data,
                                            shape = RoundedCornerShape(18.dp),
                                            containerColor = Color(0xEB2F365E),
                                            contentColor = Color.White,
                                            actionColor = MaterialTheme.colorScheme.secondary,
                                        )
                                    }
                                },
                            ) { padding ->
                                Box(Modifier.fillMaxSize().padding(padding)) {
                                    HorizontalPager(
                                        state = pager,
                                        beyondViewportPageCount = 1,
                                        userScrollEnabled = canSwipe,
                                        modifier = Modifier.fillMaxSize(),
                                        key = { pages[it].name },
                                    ) { index ->
                                        val destination = pages[index]
                                        val pageActive = !writing && pager.currentPage == index && pages[index] == state.destination
                                        val pageOffset = ((pager.currentPage - index) + pager.currentPageOffsetFraction).coerceIn(-1f, 1f)
                                        val absOffset = abs(pageOffset)
                                        Box(
                                            Modifier
                                                .fillMaxSize()
                                                .graphicsLayer {
                                                    val s = 1f - absOffset * 0.045f
                                                    scaleX = s
                                                    scaleY = s
                                                    alpha = 1f - absOffset * 0.35f
                                                }
                                                .focusProperties {
                                                    canFocus = pageActive
                                                    onEnter = { if (!pageActive) cancelFocusChange() }
                                                }
                                                .focusGroup()
                                        ) {
                                            tabs.SaveableStateProvider(destination.name) {
                                                when (destination) {
                                                    Destination.Moments -> MomentsScreen(
                                                        state = state,
                                                        selected = { selectedMoment = it },
                                                        write = { model.navigate(Destination.Write) },
                                                        retry = { model.refreshMoments(force = true) },
                                                        dismissReceipt = model::dismissSaveReceipt,
                                                        openTasks = model::openTasks,
                                                        retryWriting = model::retryWritingSync,
                                                        openReview = { model.navigate(Destination.Review) },
                                                        active = pageActive,
                                                    )
                                                    Destination.Write -> Unit
                                                    Destination.Review -> ReviewScreen(
                                                        state = state,
                                                        load = model::loadReview,
                                                        selected = { selectedMoment = it },
                                                    )
                                                    Destination.Tasks -> TasksScreen(
                                                        state = state,
                                                        refresh = { model.refreshTasks(restart = true) },
                                                        complete = model::completeTask,
                                                        edit = model::editTask,
                                                        add = model::openTaskForm,
                                                        reminders = model::taskReminders,
                                                        write = { model.navigate(Destination.Write) },
                                                        active = pageActive,
                                                    )
                                                    Destination.Graph -> ConnectionsScreen(
                                                        state = state,
                                                        refresh = model::loadGraph,
                                                        selectedMoment = { selectedMoment = it },
                                                    )
                                                    Destination.Settings -> SettingsScreen(
                                                        state = state,
                                                        appearance = model::appearance,
                                                        signOut = model::signOut,
                                                        checkServices = model::checkServices,
                                                        sync = { model.syncFromCloud(force = true) },
                                                    )
                                                }
                                            }
                                        }
                                    }
                                    AnimatedVisibility(
                                        visible = writing,
                                        enter = slideInHorizontally(spring(stiffness = Spring.StiffnessMediumLow)) { it } + fadeIn(tween(180)),
                                        exit = slideOutHorizontally(spring(stiffness = Spring.StiffnessMedium)) { it } + fadeOut(tween(140)),
                                        modifier = Modifier.fillMaxSize(),
                                    ) {
                                        AugustBackdrop {
                                            WriteScreen(state, edit = model::edit, save = model::save)
                                        }
                                    }
                                }
                            }
                            if (!writing) {
                                SavedPassageFlightOverlay(
                                    savedNote = state.savedNote,
                                    savedWriting = state.savedWriting,
                                    onArrive = { arrivedTab = it },
                                )
                            }
                        }
                    }
                }
                if (state.taskFormOpen && (state.device.session != null || state.preview)) {
                    TaskEditor(
                        busy = state.creatingTask,
                        saveError = state.taskFormError,
                        close = model::closeTaskForm,
                        save = model::createTask,
                    )
                }
                selectedMoment?.let { moment ->
                    ModalBottomSheet(
                        onDismissRequest = { selectedMoment = null },
                        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
                        containerColor = MaterialTheme.colorScheme.surface,
                        contentColor = Color.White,
                    ) {
                        MomentDetail(
                            moment,
                            share = {
                                val share = Intent(Intent.ACTION_SEND).apply {
                                    type = "text/plain"
                                    putExtra(Intent.EXTRA_TEXT, moment.content)
                                }
                                context.startActivity(Intent.createChooser(share, "Share moment"))
                            },
                        )
                    }
                }
                state.error?.let { message ->
                    AlertDialog(
                        onDismissRequest = model::dismissError,
                        title = { Text("Couldn't finish that") },
                        text = { Text(message) },
                        confirmButton = { TextButton(onClick = model::dismissError) { Text("Got it") } },
                    )
                }
                if (state.incomingShare != null && (state.device.session != null || state.preview)) {
                    AlertDialog(
                        onDismissRequest = model::dismissShare,
                        title = { Text("Keep this in your journal?") },
                        text = { Text("Add the shared text to your current draft. You can edit it before saving.") },
                        confirmButton = {
                            TextButton(onClick = model::acceptShare, enabled = !state.saving) { Text("Add to draft") }
                        },
                        dismissButton = { TextButton(onClick = model::dismissShare) { Text("Cancel") } },
                    )
                }
            }
        }
    }
}

@Composable
private fun AugustTopBar(
    state: JournalUiState,
    writing: Boolean,
    pagerOffset: Float,
    arrivedTab: Destination?,
    updateReady: Boolean,
    onBack: () -> Unit,
    onRefreshMoments: () -> Unit,
    navigate: (Destination) -> Unit,
) {
    val haptics = LocalHapticFeedback.current
    val dark = LocalAugustDark.current
    val greetingName = remember(state.device.session?.user?.email, state.preview) {
        if (state.preview) "Explorer"
        else state.device.session?.user?.email
            ?.substringBefore('@')
            ?.split('.', '_', '-')
            ?.firstOrNull { it.isNotBlank() }
            ?.replaceFirstChar { it.uppercase() }
    }
    Column(Modifier.fillMaxWidth().statusBarsPadding()) {
        if (writing) {
            Row(
                Modifier.fillMaxWidth().height(56.dp).padding(horizontal = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = onBack) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back to journal", tint = Color.White)
                }
                Spacer(Modifier.width(4.dp))
                Text(
                    "New moment",
                    style = MaterialTheme.typography.titleLarge,
                    color = Color.White,
                )
            }
        } else {
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(
                    Modifier.weight(1f),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    AugustCrestMark(Modifier.size(26.dp))
                    Text(
                        text = if (greetingName != null) "Hi, $greetingName" else "August",
                        style = MaterialTheme.typography.titleMedium,
                        color = Color.White,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                if (state.preview) {
                    Surface(
                        onClick = { navigate(Destination.Settings) },
                        shape = RoundedCornerShape(999.dp),
                        color = Color.White.copy(alpha = if (dark) 0.14f else 0.22f),
                        border = BorderStroke(1.dp, Color.White.copy(alpha = 0.36f)),
                    ) {
                        Text(
                            "Sample journal",
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 7.dp),
                            style = MaterialTheme.typography.labelMedium,
                            color = Color.White,
                        )
                    }
                } else {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        if (updateReady) {
                            Surface(
                                onClick = { navigate(Destination.Settings) },
                                shape = RoundedCornerShape(999.dp),
                                color = Color.White,
                            ) {
                                Text(
                                    "Update",
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                                    style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                    color = GlassInkDark,
                                )
                            }
                        }
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = Color.White.copy(alpha = if (dark) 0.12f else 0.20f),
                            border = BorderStroke(1.dp, Color.White.copy(alpha = 0.34f)),
                        ) {
                            Row(
                                Modifier.padding(horizontal = 4.dp, vertical = 2.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                if (state.destination == Destination.Moments) {
                                    IconButton(
                                        onClick = onRefreshMoments,
                                        enabled = !state.loadingMoments,
                                        modifier = Modifier.size(36.dp),
                                    ) {
                                        Icon(Icons.Default.Refresh, "Refresh moments", Modifier.size(18.dp), tint = Color.White)
                                    }
                                }
                                IconButton(
                                    onClick = { navigate(Destination.Settings) },
                                    modifier = Modifier.size(36.dp),
                                ) {
                                    Icon(Icons.Default.Settings, "Open settings", Modifier.size(18.dp), tint = Color.White)
                                }
                            }
                        }
                    }
                }
            }
            val tabs = remember {
                listOf(
                    Destination.Moments to "Journal",
                    Destination.Tasks to "Tasks",
                    Destination.Review to "Review",
                    Destination.Graph to "Graph",
                    Destination.Settings to "Settings",
                )
            }
            BoxWithConstraints(
                Modifier.fillMaxWidth().padding(horizontal = 12.dp).padding(bottom = 8.dp)
            ) {
                val tabWidth = maxWidth / tabs.size
                val tabWidthPx = with(LocalDensity.current) { tabWidth.toPx() }
                val clampedOffset = pagerOffset.coerceIn(0f, (tabs.size - 1).toFloat())

                // Continuously sliding frosted glass indicator pill + crisp bottom accent
                Box(
                    Modifier
                        .width(tabWidth)
                        .height(34.dp)
                        .graphicsLayer { translationX = clampedOffset * tabWidthPx }
                        .clip(RoundedCornerShape(999.dp))
                        .background(Color.White.copy(alpha = if (dark) 0.18f else 0.26f))
                        .border(BorderStroke(1.dp, Color.White.copy(alpha = 0.45f)), RoundedCornerShape(999.dp)),
                    contentAlignment = Alignment.BottomCenter,
                ) {
                    Box(
                        Modifier
                            .padding(bottom = 3.dp)
                            .width(20.dp)
                            .height(2.dp)
                            .clip(RoundedCornerShape(1.dp))
                            .background(Color.White)
                    )
                }

                Row(
                    Modifier.fillMaxWidth().height(34.dp).selectableGroup(),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    tabs.forEach { (target, label) ->
                        val selected = target == state.destination
                        val arriving = arrivedTab == target
                        val arrivalScale = remember { Animatable(1f) }
                        LaunchedEffect(arriving) {
                            if (arriving) {
                                arrivalScale.animateTo(1.10f, tween(140))
                                arrivalScale.animateTo(1f, spring(stiffness = Spring.StiffnessMediumLow))
                            } else {
                                arrivalScale.animateTo(1f, tween(140))
                            }
                        }
                        val interaction = remember { MutableInteractionSource() }
                        Box(
                            Modifier
                                .weight(1f)
                                .fillMaxHeight()
                                .graphicsLayer { scaleX = arrivalScale.value; scaleY = arrivalScale.value }
                                .selectable(
                                    selected = selected,
                                    role = Role.Tab,
                                    interactionSource = interaction,
                                    indication = null,
                                    onClick = {
                                        if (!selected) haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                        navigate(target)
                                    },
                                ),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                text = label,
                                fontSize = 12.sp,
                                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                                color = if (selected || arriving) Color.White else Color.White.copy(alpha = 0.72f),
                                maxLines = 1,
                                softWrap = false,
                            )
                        }
                    }
                }
            }
        }
        HorizontalDivider(thickness = 1.dp, color = Color.White.copy(alpha = 0.16f))
    }
}

private data class FlightSpec(
    val label: String,
    val target: Destination,
    val tabIndex: Int,
    val bg: Color,
    val ink: Color,
    val delayMs: Int,
)

@Composable
private fun SavedPassageFlightOverlay(
    savedNote: SaveResponse?,
    savedWriting: String,
    onArrive: (Destination?) -> Unit,
) {
    val palette = MaterialTheme.colorScheme
    var animatedNoteId by rememberSaveable { mutableStateOf<String?>(null) }
    var activeFlights by remember { mutableStateOf<List<FlightSpec>>(emptyList()) }

    LaunchedEffect(savedNote?.noteId) {
        val receipt = savedNote ?: run { activeFlights = emptyList(); onArrive(null); return@LaunchedEffect }
        if (receipt.noteId == animatedNoteId) return@LaunchedEffect
        animatedNoteId = receipt.noteId
        val items = buildList {
            receipt.tasks.take(2).forEach { task ->
                add(FlightSpec(task.title, Destination.Tasks, 1, Color.White.copy(alpha = 0.92f), GlassInkDark, size * 210))
            }
            receipt.events.take(1).forEach { event ->
                add(FlightSpec(event.title, Destination.Tasks, 1, palette.secondary.copy(alpha = 0.95f), Color(0xFF3E2230), size * 210))
            }
            val remaining = receipt.extractedCount - receipt.tasks.size - receipt.events.size
            if (remaining > 0 && size < 4) {
                val excerpt = writingPassages(savedWriting).firstOrNull { it.kind == PassageKind.Reflection }?.text
                    ?: savedWriting.trim().lineSequence().firstOrNull().orEmpty()
                add(FlightSpec(excerpt.ifBlank { "$remaining saved moments" }, Destination.Review, 2, palette.tertiary.copy(alpha = 0.95f), Color(0xFF222A52), size * 210))
            }
        }.take(4)
        if (items.isNotEmpty()) {
            activeFlights = items
            try { delay(1800) }
            finally { onArrive(null); activeFlights = emptyList() }
        }
    }

    if (activeFlights.isEmpty()) return

    val density = LocalDensity.current
    BoxWithConstraints(Modifier.fillMaxSize().clearAndSetSemantics { }) {
        val widthPx = with(density) { maxWidth.toPx() }
        val heightPx = with(density) { maxHeight.toPx() }
        val topNavY = with(density) { 104.dp.toPx() }
        activeFlights.forEach { item ->
            val progress = remember(animatedNoteId, item.label, item.delayMs) { Animatable(0f) }
            LaunchedEffect(animatedNoteId, item.label, item.delayMs) {
                delay(item.delayMs.toLong())
                progress.animateTo(1f, tween(920, easing = FastOutSlowInEasing))
                onArrive(item.target)
            }
            val startX = widthPx * 0.20f
            val startY = heightPx * (0.46f + (item.delayMs / 210) * 0.04f)
            val endX = (widthPx / 5f) * (item.tabIndex + 0.5f) - with(density) { 54.dp.toPx() }
            val endY = topNavY
            val ctrlX = (startX + endX) * 0.5f + with(density) { 28.dp.toPx() }
            val ctrlY = minOf(startY, endY) - with(density) { 40.dp.toPx() }

            fun bezier(t: Float): Pair<Float, Float> {
                val u = 1f - t
                val x = u * u * startX + 2f * u * t * ctrlX + t * t * endX
                val y = u * u * startY + 2f * u * t * ctrlY + t * t * endY
                return x to y
            }

            listOf(0.14f, 0.07f).forEachIndexed { idx, lag ->
                Canvas(
                    Modifier
                        .size((14 + idx * 4).dp)
                        .graphicsLayer {
                            val p = (progress.value - lag).coerceIn(0f, 1f)
                            val (x, y) = bezier(p)
                            translationX = x + 28f
                            translationY = y + 8f
                            alpha = if (progress.value <= 0.02f || p >= 0.96f) 0f else (1f - idx * 0.25f) * 0.65f * (1f - p)
                            val s = 1f - p * 0.4f
                            scaleX = s
                            scaleY = s
                        }
                ) { drawSparkle(Offset(size.width / 2, size.height / 2), size.minDimension / 2, Color.White.copy(alpha = 0.85f)) }
            }

            Surface(
                shape = RoundedCornerShape(999.dp),
                color = item.bg,
                border = BorderStroke(1.dp, Color.White.copy(alpha = 0.6f)),
                shadowElevation = 6.dp,
                modifier = Modifier
                    .widthIn(max = 180.dp)
                    .graphicsLayer {
                        val t = progress.value
                        val (x, y) = bezier(t)
                        translationX = x
                        translationY = y
                        val s = if (t < 0.18f) 0.88f + (t / 0.18f) * 0.2f else 1.08f - ((t - 0.18f) / 0.82f) * 0.82f
                        scaleX = s
                        scaleY = s
                        alpha = when {
                            t <= 0.02f -> 0f
                            t < 0.12f -> t / 0.12f
                            t > 0.82f -> (1f - t) / 0.18f
                            else -> 1f
                        }.coerceIn(0f, 1f)
                    },
            ) {
                Text(
                    item.label,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                    color = item.ink,
                    style = MaterialTheme.typography.labelMedium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}
