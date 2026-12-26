package app.august.nativejournal.ui

import android.content.Intent
import androidx.activity.compose.BackHandler
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Star
import kotlinx.coroutines.launch
import java.util.UUID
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
    var quickCaptureOpen by remember { mutableStateOf(false) }
    var searchOpen by remember { mutableStateOf(false) }
    var worldTab by rememberSaveable { mutableStateOf(0) } // 0 = Activities, 1 = Universe
    var memoriesTab by rememberSaveable { mutableStateOf(0) } // 0 = Journal, 1 = Discover
    var journeyTab by rememberSaveable { mutableStateOf(0) } // 0 = Timeline, 1 = Sunday Review
    val appScope = rememberCoroutineScope()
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

    val darkTheme = when (state.device.appearance) {
        "dark" -> true
        "light" -> false
        else -> androidx.compose.foundation.isSystemInDarkTheme()
    }
    AugustTheme(state.device.appearance, lightSystemBars = !darkTheme) {
        val tabs = remember {
            listOf(
                Destination.Hub,      // 0: Home
                Destination.Universe, // 1: My World (Activities + Universe)
                Destination.Moments,  // 2: Memories (Journal + Discover)
                Destination.Review,   // 3: Journey (Timeline + Sunday Review)
                Destination.Tasks,    // 4: Tasks & reminders (via top bar)
                Destination.Settings, // 5: Settings (via top bar)
            )
        }
        val pager = rememberPagerState(
            initialPage = tabs.indexOf(state.destination).coerceAtLeast(0),
            pageCount = { tabs.size },
        )
        AugustBackdrop(
            blueAlpha = {
                if (state.booting || (state.device.session == null && !state.preview)) 1f
                else 0f
            },
        ) {
            Surface(Modifier.fillMaxSize(), color = Color.Transparent) {
                when {
                    state.booting -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = Color.White)
                    }
                    state.device.session == null && !state.preview -> CompositionLocalProvider(LocalAugustBlueSurface provides false) {
                        WelcomeScreen(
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
                    }
                    else -> key(account, state.preview) {
                        val stateHolder = rememberSaveableStateHolder()
                        // Disable outer pager swipe on Tasks so horizontal card-deck drags stay responsive.
                        val canSwipe by remember { derivedStateOf { pager.currentPage < 4 } }
                        var arrivedTab by remember { mutableStateOf<Destination?>(null) }
                        val updateReady = updateState.phase == UpdatePhase.Available || updateState.phase == UpdatePhase.Ready
                        LaunchedEffect(state.destination) {
                            focus.clearFocus(force = true)
                            keyboard?.hide()
                            val index = tabs.indexOf(state.destination)
                            if (index >= 0 && pager.currentPage != index) {
                                pager.animateScrollToPage(index, animationSpec = spring(stiffness = Spring.StiffnessMediumLow))
                            }
                        }
                        LaunchedEffect(pager) {
                            snapshotFlow { pager.settledPage }.drop(1).distinctUntilChanged().collect { index ->
                                val destination = model.state.value.destination
                                if (tabs[index] != destination) model.navigate(tabs[index])
                            }
                        }
                        BackHandler(state.destination != Destination.Hub) {
                            focus.clearFocus(force = true)
                            keyboard?.hide()
                            model.navigate(Destination.Hub)
                        }
                        Box(Modifier.fillMaxSize()) {
                            Scaffold(
                                containerColor = Color.Transparent,
                                contentWindowInsets = WindowInsets(0, 0, 0, 0),
                                topBar = {
                                    CompositionLocalProvider(LocalAugustBlueSurface provides false) {
                                        AugustTopBar(
                                            state = state,
                                            updateReady = updateReady,
                                            onRefreshMoments = {
                                                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                                model.refreshMoments(force = true)
                                            },
                                            onOpenSearch = { searchOpen = true },
                                            navigate = model::navigate,
                                        )
                                    }
                                },
                                bottomBar = {
                                    CompositionLocalProvider(LocalAugustBlueSurface provides false) {
                                        AugustBottomBar(
                                            current = state.destination,
                                            onSelect = { dest ->
                                                if (dest != state.destination) {
                                                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                                }
                                                model.navigate(dest)
                                            },
                                            onCapture = {
                                                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                                if (state.preview) model.navigate(Destination.Moments)
                                                else quickCaptureOpen = true
                                            },
                                        )
                                    }
                                },
                                snackbarHost = {
                                    SnackbarHost(snackbar) { data ->
                                        Snackbar(
                                            snackbarData = data,
                                            shape = RoundedCornerShape(18.dp),
                                            containerColor = Color(0xFF141720),
                                            contentColor = Color.White,
                                            actionColor = Color(0xFFF08AB0),
                                        )
                                    }
                                },
                            ) { padding ->
                                Box(Modifier.fillMaxSize().padding(padding)) {
                                    HorizontalPager(
                                        state = pager,
                                        beyondViewportPageCount = 0,
                                        userScrollEnabled = canSwipe,
                                        modifier = Modifier.fillMaxSize(),
                                        key = { tabs[it].name },
                                    ) { index ->
                                        val destination = tabs[index]
                                        val pageActive = pager.currentPage == index && tabs[index] == state.destination
                                        Box(
                                            Modifier
                                                .fillMaxSize()
                                                .focusProperties {
                                                    canFocus = pageActive
                                                    onEnter = { if (!pageActive) cancelFocusChange() }
                                                }
                                                .focusGroup()
                                        ) {
                                            stateHolder.SaveableStateProvider(destination.name) {
                                                CompositionLocalProvider(LocalAugustBlueSurface provides false) {
                                                    when (destination) {
                                                        Destination.Hub -> if (pageActive) key(state.device) {
                                                            ActivityHubScreen(
                                                                preview = state.preview,
                                                                fetchView = model::universeView,
                                                                mutate = model::universe,
                                                                quickLog = { text, key -> model.quickNote(text, key) },
                                                                initialSection = HubSection.Overview,
                                                                showSectionTabs = false,
                                                            )
                                                        }
                                                        Destination.Universe -> Column(Modifier.fillMaxSize()) {
                                                            SegmentedSwitchRow(
                                                                options = listOf("Activities", "Universe"),
                                                                selected = worldTab,
                                                                onSelect = { worldTab = it },
                                                            )
                                                            Box(Modifier.weight(1f)) {
                                                                if (pageActive) key(state.device, worldTab) {
                                                                    if (worldTab == 0) {
                                                                        ActivityHubScreen(
                                                                            preview = state.preview,
                                                                            fetchView = model::universeView,
                                                                            mutate = model::universe,
                                                                            quickLog = { text, key -> model.quickNote(text, key) },
                                                                            initialSection = HubSection.Activities,
                                                                            showSectionTabs = false,
                                                                        )
                                                                    } else {
                                                                        UniverseScreen(state.preview, model::universe)
                                                                    }
                                                                }
                                                            }
                                                        }
                                                        Destination.Moments, Destination.Write -> Column(Modifier.fillMaxSize()) {
                                                            SegmentedSwitchRow(
                                                                options = listOf("Journal", "Collections", "Discover"),
                                                                selected = memoriesTab,
                                                                onSelect = { memoriesTab = it },
                                                            )
                                                            Box(Modifier.weight(1f)) {
                                                                if (memoriesTab == 0) {
                                                                    MomentsScreen(
                                                                        state = state,
                                                                        selected = { selectedMoment = it },
                                                                        edit = model::edit,
                                                                        save = model::save,
                                                                        retry = { model.refreshMoments(force = true) },
                                                                        dismissReceipt = model::dismissSaveReceipt,
                                                                        openTasks = model::openTasks,
                                                                        retryWriting = model::retryWritingSync,
                                                                        active = pageActive,
                                                                    )
                                                                } else if (memoriesTab == 1 && pageActive) key(state.device) {
                                                                    UniverseScreen(state.preview, model::universe)
                                                                } else if (pageActive) key(state.device) {
                                                                    ActivityHubScreen(
                                                                        preview = state.preview,
                                                                        fetchView = model::universeView,
                                                                        mutate = model::universe,
                                                                        quickLog = { text, key -> model.quickNote(text, key) },
                                                                        initialSection = HubSection.Discover,
                                                                        showSectionTabs = false,
                                                                    )
                                                                }
                                                            }
                                                        }
                                                        Destination.Review -> Column(Modifier.fillMaxSize()) {
                                                            SegmentedSwitchRow(
                                                                options = listOf("Timeline", "Sunday Review"),
                                                                selected = journeyTab,
                                                                onSelect = { journeyTab = it },
                                                            )
                                                            Box(Modifier.weight(1f)) {
                                                                if (journeyTab == 0 && pageActive) key(state.device) {
                                                                    ActivityHubScreen(
                                                                        preview = state.preview,
                                                                        fetchView = model::universeView,
                                                                        mutate = model::universe,
                                                                        quickLog = { text, key -> model.quickNote(text, key) },
                                                                        initialSection = HubSection.History,
                                                                        showSectionTabs = false,
                                                                    )
                                                                } else if (journeyTab == 1) {
                                                                    ReviewScreen(
                                                                        state = state,
                                                                        load = model::loadReview,
                                                                        selected = { selectedMoment = it },
                                                                    )
                                                                }
                                                            }
                                                        }
                                                        Destination.Tasks -> TasksScreen(
                                                            state = state,
                                                            refresh = { model.refreshTasks(restart = true) },
                                                            complete = model::completeTask,
                                                            edit = model::editTask,
                                                            toggleSubtask = model::toggleSubtask,
                                                            add = model::openTaskForm,
                                                            reminders = model::taskReminders,
                                                            write = { model.navigate(Destination.Moments) },
                                                            active = pageActive,
                                                        )
                                                        Destination.Graph -> Unit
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
                                    }
                                }
                            }
                            SavedPassageFlightOverlay(
                                savedNote = state.savedNote,
                                savedWriting = state.savedWriting,
                                onArrive = { arrivedTab = it },
                            )
                        }
                    }
                }
                if (searchOpen && !state.preview) {
                    ModalBottomSheet(
                        onDismissRequest = { searchOpen = false },
                        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
                        containerColor = MaterialTheme.colorScheme.surface,
                        contentColor = MaterialTheme.colorScheme.onSurface,
                    ) {
                        Box(Modifier.fillMaxWidth().heightIn(min = 380.dp, max = 560.dp)) {
                            ActivityHubScreen(
                                preview = state.preview,
                                fetchView = model::universeView,
                                mutate = model::universe,
                                quickLog = { text, key -> model.quickNote(text, key) },
                                initialSection = HubSection.Search,
                                showSectionTabs = false,
                            )
                        }
                    }
                }
                if (quickCaptureOpen && !state.preview) {
                    var captureText by remember { mutableStateOf("") }
                    var captureBusy by remember { mutableStateOf(false) }
                    var captureErr by remember { mutableStateOf<String?>(null) }
                    var captureResult by remember { mutableStateOf<SaveResponse?>(null) }
                    var skipAi by remember { mutableStateOf(false) }
                    var hideFromHome by remember { mutableStateOf(false) }
                    var excludeDiscovery by remember { mutableStateOf(false) }
                    ModalBottomSheet(
                        onDismissRequest = { if (!captureBusy) quickCaptureOpen = false },
                        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
                        containerColor = MaterialTheme.colorScheme.surface,
                        contentColor = MaterialTheme.colorScheme.onSurface,
                    ) {
                        Column(
                            Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 12.dp).imePadding().navigationBarsPadding(),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Text("Quick capture", style = MaterialTheme.typography.titleLarge)
                            OutlinedTextField(
                                value = captureText,
                                onValueChange = { captureText = it },
                                modifier = Modifier.fillMaxWidth(),
                                minLines = 3,
                                label = { Text("Capture a thought, update, or interaction…") },
                                colors = GlassFieldColors(),
                            )
                            // Part 12: Per-note privacy controls
                            Row(
                                Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                FilterChip(
                                    selected = skipAi,
                                    onClick = { skipAi = !skipAi },
                                    label = { Text("No AI", fontSize = 11.sp) },
                                    colors = GlassChipColors(),
                                    border = glassChipBorder(skipAi),
                                )
                                FilterChip(
                                    selected = hideFromHome,
                                    onClick = { hideFromHome = !hideFromHome },
                                    label = { Text("Hide from Home", fontSize = 11.sp) },
                                    colors = GlassChipColors(),
                                    border = glassChipBorder(hideFromHome),
                                )
                                FilterChip(
                                    selected = excludeDiscovery,
                                    onClick = { excludeDiscovery = !excludeDiscovery },
                                    label = { Text("No Discover", fontSize = 11.sp) },
                                    colors = GlassChipColors(),
                                    border = glassChipBorder(excludeDiscovery),
                                )
                            }
                            captureErr?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error) }
                            captureResult?.let { saved ->
                                val statusTitle = when (saved.organizationStatus) {
                                    "saved_no_ai" -> "Saved privately (not sent to AI)"
                                    "saved_pending_ai" -> "Saved safely — pending AI organization"
                                    else -> "Saved & organized"
                                }
                                GlassCard(Modifier.fillMaxWidth()) {
                                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Text(
                                            statusTitle,
                                            style = MaterialTheme.typography.titleSmall,
                                            color = MaterialTheme.colorScheme.primary,
                                        )
                                        if (saved.organizedUpdates.isNotEmpty()) {
                                            saved.organizedUpdates.forEach { u ->
                                                Text(
                                                    "${u.activityName}: ${u.summary}",
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = surfacePrimaryInk(),
                                                )
                                            }
                                        } else if (saved.organizationStatus == "saved_pending_ai") {
                                            Text(
                                                "Your words are stored safely and queued for AI organization when available.",
                                                style = MaterialTheme.typography.bodySmall,
                                                color = surfaceSecondaryInk(),
                                            )
                                        } else if (saved.organizationStatus == "saved_no_ai") {
                                            Text(
                                                "Stored directly in your account without calling Gemini.",
                                                style = MaterialTheme.typography.bodySmall,
                                                color = surfaceSecondaryInk(),
                                            )
                                        } else {
                                            Text(
                                                "Saved ${saved.extractedCount} memories" +
                                                    (if (saved.tasks.isNotEmpty()) " · ${saved.tasks.size} task(s)" else "") +
                                                    (if (saved.events.isNotEmpty()) " · ${saved.events.size} event(s)" else ""),
                                                style = MaterialTheme.typography.bodySmall,
                                                color = surfaceSecondaryInk(),
                                            )
                                        }
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            if (saved.organizationStatus == "saved_pending_ai") {
                                                TextButton(
                                                    enabled = !captureBusy,
                                                    onClick = {
                                                        captureBusy = true
                                                        appScope.launch {
                                                            try {
                                                                model.universe("retry_pending", "", "retry")
                                                                captureResult = saved.copy(organizationStatus = "organized")
                                                            } catch (e: Exception) {
                                                                captureErr = e.message
                                                            } finally {
                                                                captureBusy = false
                                                            }
                                                        }
                                                    },
                                                ) { Text("Organize now", fontSize = 12.sp) }
                                            }
                                            TextButton(
                                                enabled = !captureBusy,
                                                onClick = {
                                                    captureBusy = true
                                                    appScope.launch {
                                                        try {
                                                            model.deleteNote(saved.noteId)
                                                            captureResult = null
                                                        } catch (e: Exception) {
                                                            captureErr = e.message ?: "Could not undo."
                                                        } finally {
                                                            captureBusy = false
                                                        }
                                                    }
                                                },
                                            ) { Text("Undo", fontSize = 12.sp) }
                                            TextButton(
                                                onClick = {
                                                    quickCaptureOpen = false
                                                    model.navigate(Destination.Review)
                                                },
                                            ) { Text("View", fontSize = 12.sp) }
                                        }
                                    }
                                }
                            }
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                                TextButton(onClick = { quickCaptureOpen = false }, enabled = !captureBusy) { Text("Close") }
                                Spacer(Modifier.width(8.dp))
                                Button(
                                    enabled = captureText.isNotBlank() && !captureBusy,
                                    colors = glassPillButtonColors(),
                                    onClick = {
                                        val note = captureText.trim()
                                        captureBusy = true
                                        captureErr = null
                                        captureResult = null
                                        appScope.launch {
                                            try {
                                                val saved = model.quickNote(
                                                    content = note,
                                                    retryKey = "android-qc-${UUID.randomUUID()}",
                                                    skipAi = skipAi,
                                                    hideFromHome = hideFromHome,
                                                    excludeFromDiscovery = excludeDiscovery,
                                                )
                                                captureText = ""
                                                captureResult = saved
                                            } catch (e: Exception) {
                                                captureErr = e.message ?: "Could not save right now."
                                            } finally {
                                                captureBusy = false
                                            }
                                        }
                                    },
                                ) { Text(if (captureBusy) (if (skipAi) "Saving…" else "Organizing…") else "Save thought") }
                            }
                        }
                    }
                }
                if (state.taskFormOpen && (state.device.session != null || state.preview)) {
                    CompositionLocalProvider(LocalAugustBlueSurface provides false) {
                        TaskEditor(
                            busy = state.creatingTask,
                            saveError = state.taskFormError,
                            close = model::closeTaskForm,
                            save = model::createTask,
                        )
                    }
                }
                selectedMoment?.let { moment ->
                    CompositionLocalProvider(LocalAugustBlueSurface provides false) {
                        ModalBottomSheet(
                            onDismissRequest = { selectedMoment = null },
                            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
                            containerColor = MaterialTheme.colorScheme.surface,
                            contentColor = MaterialTheme.colorScheme.onSurface,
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
private fun SegmentedSwitchRow(
    options: List<String>,
    selected: Int,
    onSelect: (Int) -> Unit,
) {
    Row(
        Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        options.forEachIndexed { idx, label ->
            FilterChip(
                selected = selected == idx,
                onClick = { onSelect(idx) },
                label = { Text(label, fontSize = 13.sp) },
                colors = GlassChipColors(),
                border = glassChipBorder(selected == idx),
            )
        }
    }
}

@Composable
private fun AugustBottomBar(
    current: Destination,
    onSelect: (Destination) -> Unit,
    onCapture: () -> Unit,
) {
    val dark = LocalAugustDark.current
    val barBg = if (dark) Color(0xFF0A0D13) else Color(0xFFF3F1ED)
    val items = listOf(
        Triple(Destination.Hub, "Home", Icons.Default.Home),
        Triple(Destination.Universe, "My World", Icons.Default.Place),
        Triple(Destination.Moments, "Memories", Icons.Default.Star),
        Triple(Destination.Review, "Journey", Icons.Default.DateRange),
    )
    Surface(
        color = barBg,
        tonalElevation = 2.dp,
        shadowElevation = 6.dp,
    ) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding()) {
            HorizontalDivider(thickness = 1.dp, color = surfaceDividerColor())
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceAround,
            ) {
                items.take(2).forEach { (dest, label, icon) ->
                    val selected = current == dest
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(14.dp))
                            .selectable(selected = selected, role = Role.Tab, onClick = { onSelect(dest) })
                            .padding(vertical = 6.dp),
                    ) {
                        Icon(
                            icon,
                            contentDescription = label,
                            modifier = Modifier.size(22.dp),
                            tint = if (selected) MaterialTheme.colorScheme.primary else surfaceSecondaryInk(),
                        )
                        Spacer(Modifier.height(2.dp))
                        Text(
                            label,
                            fontSize = 11.sp,
                            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                            color = if (selected) MaterialTheme.colorScheme.primary else surfaceSecondaryInk(),
                            maxLines = 1,
                        )
                    }
                }

                // Central + Quick Capture button
                FilledIconButton(
                    onClick = onCapture,
                    modifier = Modifier.size(48.dp),
                    shape = CircleShape,
                    colors = IconButtonDefaults.filledIconButtonColors(
                        containerColor = MaterialTheme.colorScheme.primary,
                        contentColor = MaterialTheme.colorScheme.onPrimary,
                    ),
                ) {
                    Icon(Icons.Default.Add, contentDescription = "Quick capture", modifier = Modifier.size(26.dp))
                }

                items.drop(2).forEach { (dest, label, icon) ->
                    val selected = current == dest
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(14.dp))
                            .selectable(selected = selected, role = Role.Tab, onClick = { onSelect(dest) })
                            .padding(vertical = 6.dp),
                    ) {
                        Icon(
                            icon,
                            contentDescription = label,
                            modifier = Modifier.size(22.dp),
                            tint = if (selected) MaterialTheme.colorScheme.primary else surfaceSecondaryInk(),
                        )
                        Spacer(Modifier.height(2.dp))
                        Text(
                            label,
                            fontSize = 11.sp,
                            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                            color = if (selected) MaterialTheme.colorScheme.primary else surfaceSecondaryInk(),
                            maxLines = 1,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun AugustTopBar(
    state: JournalUiState,
    updateReady: Boolean,
    onRefreshMoments: () -> Unit,
    onOpenSearch: () -> Unit,
    navigate: (Destination) -> Unit,
) {
    val dark = LocalAugustDark.current
    val primaryInk = surfacePrimaryInk()
    val pillBg = if (dark) Color(0xFF1C2333) else Color.White
    val pillBorder = if (dark) StudioBorderDark else StudioBorderLight
    val openTaskCount = remember(state.tasks) { state.tasks.count { !it.completed } }

    Column(Modifier.fillMaxWidth().statusBarsPadding()) {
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
                AugustCrestMark(Modifier.size(26.dp), tint = primaryInk)
                Text(
                    text = "August",
                    style = MaterialTheme.typography.titleLarge,
                    color = primaryInk,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            if (state.preview) {
                Surface(
                    onClick = { navigate(Destination.Settings) },
                    shape = RoundedCornerShape(999.dp),
                    color = pillBg,
                    border = BorderStroke(1.dp, pillBorder),
                ) {
                    Text(
                        "Preview",
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 7.dp),
                        style = MaterialTheme.typography.labelMedium,
                        color = primaryInk,
                    )
                }
            } else {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    if (updateReady) {
                        Surface(
                            onClick = { navigate(Destination.Settings) },
                            shape = RoundedCornerShape(999.dp),
                            color = MaterialTheme.colorScheme.primary,
                        ) {
                            Text(
                                "Update",
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = MaterialTheme.colorScheme.onPrimary,
                            )
                        }
                    }
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = pillBg,
                        border = BorderStroke(1.dp, pillBorder),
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
                                    Icon(Icons.Default.Refresh, "Refresh", Modifier.size(18.dp), tint = primaryInk)
                                }
                            }
                            IconButton(
                                onClick = { navigate(Destination.Tasks) },
                                modifier = Modifier.size(36.dp),
                            ) {
                                Icon(
                                    Icons.Default.CheckCircle,
                                    contentDescription = if (openTaskCount > 0) "Tasks ($openTaskCount open)" else "Tasks",
                                    modifier = Modifier.size(18.dp),
                                    tint = if (state.destination == Destination.Tasks) MaterialTheme.colorScheme.primary else primaryInk,
                                )
                            }
                            IconButton(
                                onClick = onOpenSearch,
                                modifier = Modifier.size(36.dp),
                            ) {
                                Icon(Icons.Default.Search, "Search", Modifier.size(18.dp), tint = primaryInk)
                            }
                            IconButton(
                                onClick = { navigate(Destination.Settings) },
                                modifier = Modifier.size(36.dp),
                            ) {
                                Icon(
                                    Icons.Default.Settings,
                                    "Settings",
                                    Modifier.size(18.dp),
                                    tint = if (state.destination == Destination.Settings) MaterialTheme.colorScheme.primary else primaryInk,
                                )
                            }
                        }
                    }
                }
            }
        }
        HorizontalDivider(thickness = 1.dp, color = surfaceDividerColor())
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
            val endX = (widthPx / 4f) * (item.tabIndex + 0.5f) - with(density) { 54.dp.toPx() }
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
