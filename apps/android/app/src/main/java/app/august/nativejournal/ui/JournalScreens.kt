package app.august.nativejournal.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ExitToApp
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.august.nativejournal.BuildConfig
import app.august.nativejournal.JournalUiState
import app.august.nativejournal.data.Moment
import app.august.nativejournal.data.PUBLIC_JOURNAL
import app.august.nativejournal.data.accountKey
import app.august.nativejournal.data.selectedReviewMoments
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MomentsScreen(
    state: JournalUiState,
    selected: (Moment) -> Unit,
    edit: (String) -> Unit,
    save: () -> Unit,
    retry: () -> Unit,
    dismissReceipt: () -> Unit,
    openTasks: () -> Unit,
    retryWriting: () -> Unit = {},
    active: Boolean = true,
) {
    var query by rememberSaveable { mutableStateOf("") }
    var category by rememberSaveable { mutableStateOf<String?>(null) }
    var searching by rememberSaveable { mutableStateOf(false) }
    val categories = remember(state.moments) { state.moments.map { it.category }.distinct().sorted() }
    val filtered = remember(state.moments, query, category) {
        state.moments.filter { moment ->
            (category == null || category == moment.category) &&
                (query.isBlank() || listOf(
                    moment.content,
                    moment.memory?.title.orEmpty(),
                    categoryLabel(moment.category),
                    moment.tags.joinToString(" "),
                ).any { it.contains(query.trim(), ignoreCase = true) })
        }
    }
    val list = rememberLazyListState()
    val scope = rememberCoroutineScope()
    LaunchedEffect(state.savedNote?.noteId) {
        if (state.savedNote != null) list.scrollToItem(1)
    }
    val bottomPadding = WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding() + 28.dp
    CompositionLocalProvider(LocalAugustBlueSurface provides false) {
        PullToRefreshBox(
            isRefreshing = state.loadingMoments && state.moments.isNotEmpty() && !state.preview,
            onRefresh = { if (!state.preview) retry() },
            modifier = Modifier.fillMaxSize(),
        ) {
            LazyColumn(
                state = list,
                modifier = Modifier.fillMaxSize().imePadding(),
                contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 12.dp, bottom = bottomPadding),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                item { EditorialWritingHero(state, edit, save, openTasks) }
                val waiting = state.device.queuedNotes[state.device.accountKey()].orEmpty()
                if (waiting.isNotEmpty()) item {
                    var expanded by remember { mutableStateOf(false) }
                    GlassCard(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text(
                                "${waiting.size} ${if (waiting.size == 1) "entry" else "entries"} saved on this device",
                                style = MaterialTheme.typography.titleMedium,
                                color = surfacePrimaryInk(),
                            )
                            Text(
                                state.autosaveError ?: "Syncs to Tasks and Review automatically when connected.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = surfaceSecondaryInk(),
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                TextButton(
                                    onClick = { expanded = !expanded },
                                    colors = ButtonDefaults.textButtonColors(contentColor = surfacePrimaryInk()),
                                ) { Text(if (expanded) "Hide writing" else "View saved writing") }
                                FilledTonalButton(
                                    onClick = retryWriting,
                                    shape = RoundedCornerShape(999.dp),
                                    colors = glassTonalButtonColors(),
                                ) { Text("Retry sync") }
                            }
                            if (expanded) waiting.forEach { note -> Text(note.content, color = surfacePrimaryInk()) }
                        }
                    }
                }
                state.savedNote?.let { receipt ->
                    item(key = "receipt:${receipt.noteId}") { NoteReceipt(receipt, state, dismissReceipt, openTasks) }
                }
                item {
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Text("Recent moments", Modifier.weight(1f), style = plannerTitle(), color = surfacePrimaryInk())
                        IconButton(onClick = { searching = !searching; if (!searching) { query = ""; category = null } }) {
                            Icon(
                                if (searching) Icons.Default.Close else Icons.Default.Search,
                                if (searching) "Hide search" else "Search moments",
                                tint = surfacePrimaryInk(),
                            )
                        }
                    }
                }
                if (searching) item {
                    OutlinedTextField(
                        value = query,
                        onValueChange = { query = it },
                        modifier = Modifier.fillMaxWidth().focusProperties { canFocus = active },
                        placeholder = { Text("Find a moment, person, or idea") },
                        leadingIcon = { Icon(Icons.Default.Search, null) },
                        trailingIcon = {
                            if (query.isNotEmpty()) IconButton(onClick = { query = "" }) {
                                Icon(Icons.Default.Close, "Clear search")
                            }
                        },
                        singleLine = true,
                        shape = RoundedCornerShape(999.dp),
                        colors = GlassFieldColors(),
                    )
                }
                if (searching && categories.isNotEmpty()) item {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        item {
                            FilterChip(
                                selected = category == null,
                                onClick = { category = null },
                                label = { Text("All moments") },
                                colors = GlassChipColors(),
                                border = glassChipBorder(category == null),
                            )
                        }
                        items(categories) { value ->
                            val selectedChip = category == value
                            FilterChip(
                                selected = selectedChip,
                                onClick = { category = if (selectedChip) null else value },
                                label = { Text(categoryLabel(value)) },
                                colors = GlassChipColors(),
                                border = glassChipBorder(selectedChip),
                            )
                        }
                    }
                }
                if (state.loadingMoments && state.moments.isEmpty()) item {
                    LoadingCard("Opening your journal", "Your saved moments will appear here.")
                }
                state.momentsError?.let { message ->
                    item { RequestError("Couldn't load your journal", message, retry) }
                }
                if (filtered.isEmpty() && !state.loadingMoments && state.momentsError == null) item {
                    EmptyState(
                        if (state.moments.isEmpty()) "Start with something small." else "No matching moments",
                        if (state.moments.isEmpty()) "Write right above. Your journal grows one moment at a time."
                        else "Try a different word or category.",
                        if (state.moments.isEmpty()) "Jump to editor" else null,
                    ) { scope.launch { list.animateScrollToItem(0) } }
                }
                filtered.groupBy { momentDay(it.eventTimestamp) }.forEach { (day, moments) ->
                    item(key = "day:$day") {
                        Text(
                            day,
                            style = MaterialTheme.typography.labelLarge,
                            color = surfaceSecondaryInk(),
                            modifier = Modifier.animateItem().padding(top = 8.dp),
                        )
                    }
                    items(moments, key = { it.id }) { moment ->
                        MomentCard(moment, modifier = Modifier.animateItem()) { selected(moment) }
                    }
                }
            }
        }
    }
}

@Composable
fun ReviewScreen(state: JournalUiState, load: (String, Boolean) -> Unit, selected: (Moment) -> Unit) {
    val response = state.review
    val reflection = response?.review
    val list = rememberLazyListState()
    LaunchedEffect(state.reviewPeriod) { list.scrollToItem(0) }
    val bottomPadding = WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding() + 24.dp
    val primary = surfacePrimaryInk()
    val secondary = surfaceSecondaryInk()
    val accent = surfaceAccentInk()
    Column(Modifier.fillMaxSize()) {
        LazyRow(
            Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            items(listOf("7" to "7 days", "30" to "30 days", "all" to "All time")) { (period, title) ->
                val selectedChip = state.reviewPeriod == period
                FilterChip(
                    selected = selectedChip,
                    onClick = { load(period, false) },
                    label = { Text(title) },
                    colors = GlassChipColors(),
                    border = glassChipBorder(selectedChip),
                )
            }
        }
        LazyColumn(
            state = list,
            modifier = Modifier.fillMaxWidth().weight(1f),
            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 6.dp, bottom = bottomPadding),
            verticalArrangement = Arrangement.spacedBy(18.dp),
        ) {
            item { ReviewCover(state.reviewPeriod, response?.selectedCount) }
            if (state.reviewPeriod == "7" && response != null) {
                item { WeekStories(selectedReviewMoments(response.entries, "7"), reflection?.stories.orEmpty(), selected) }
            }
            if (state.loadingReview) item {
                LinearProgressIndicator(
                    Modifier.fillMaxWidth(),
                    color = accent,
                    trackColor = surfaceTrackColor(),
                )
            }
            state.reviewError?.let { message ->
                item { RequestError("Couldn't prepare your review", message) { load(state.reviewPeriod, true) } }
            }
            if (response?.status == "saved") item {
                Text(
                    if (state.loadingReview) "Saved on this device. Checking for your latest moments…"
                    else "Showing moments saved on this device.",
                    style = MaterialTheme.typography.bodySmall,
                    color = secondary,
                )
            }
            if (state.loadingReflection) item {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = accent)
                    Text("Preparing your reflection", style = MaterialTheme.typography.bodyMedium, color = primary)
                }
            }
            val reflectionError = state.reflectionError ?: response?.message?.takeIf { reflection == null && response.selectedCount > 0 }
            reflectionError?.let { message ->
                item { RequestError("Reflection unavailable", message) { load(state.reviewPeriod, true) } }
            }
            if (!state.loadingReview && state.reviewError == null && response?.selectedCount == 0) item {
                val switchToAll = state.reviewPeriod != "all"
                EmptyState(
                    "No moments in this period",
                    if (switchToAll) "You can look back at your full journal." else "Saved moments will appear here.",
                    if (switchToAll) "Review all time" else null,
                ) { load("all", false) }
            }
            reflection?.let { review ->
                item {
                    GlassCard(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text(review.opening, style = MaterialTheme.typography.bodyLarge, color = primary)
                            response.message?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = secondary) }
                        }
                    }
                }
                review.focus?.let { insight -> item { InsightCard(insight, response.entries, selected, featured = true) } }
                listOf("Progress" to review.progress, "Experiences" to review.experiences, "Lessons" to review.lessons, "Patterns" to review.patterns).forEach { (title, insights) ->
                    if (insights.isNotEmpty()) item {
                        Text(title, style = MaterialTheme.typography.titleLarge, color = primary)
                    }
                    items(insights) { insight -> InsightCard(insight, response.entries, selected) }
                }
                review.nextStep?.let { insight ->
                    item { Text("A next step", style = MaterialTheme.typography.titleLarge, color = primary) }
                    item { InsightCard(insight, response.entries, selected) }
                }
                if (review.question.isNotBlank()) item {
                    GlassCard(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(22.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            Text(
                                "SOMETHING TO SIT WITH",
                                style = MaterialTheme.typography.labelSmall.copy(letterSpacing = 1.2.sp),
                                color = accent,
                            )
                            Text(review.question, style = MaterialTheme.typography.titleLarge, color = primary)
                        }
                    }
                }
                if (!state.preview) item {
                    TextButton(
                        onClick = { load(state.reviewPeriod, true) },
                        colors = ButtonDefaults.textButtonColors(contentColor = accent),
                    ) {
                        Icon(Icons.Default.Refresh, null, Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Prepare a fresh reflection")
                    }
                }
            }
            if (response?.intentions?.isNotEmpty() == true) {
                item { Text("Things you're carrying forward", style = MaterialTheme.typography.titleLarge, color = primary) }
                items(response.intentions) { intention ->
                    GlassCard(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            Text(
                                "${intention.kind.replaceFirstChar { it.uppercase() }} · ${intention.status.replaceFirstChar { it.uppercase() }}",
                                style = MaterialTheme.typography.labelMedium,
                                color = accent,
                            )
                            Text(intention.title, style = MaterialTheme.typography.titleMedium, color = primary)
                            if (intention.reflection.isNotBlank()) Text(intention.reflection, color = primary.copy(alpha = 0.88f))
                            if (intention.gap.isNotBlank()) Text(intention.gap, color = secondary)
                            if (intention.nextStep.isNotBlank()) Text(intention.nextStep, style = MaterialTheme.typography.bodyLarge, color = primary)
                            intention.deadline?.let { Text("Target: $it", style = MaterialTheme.typography.labelMedium, color = secondary) }
                            SourceMoments(intention.sourceIds, response.entries, selected)
                        }
                    }
                }
            }
            val savedMoments = response?.let { selectedReviewMoments(it.entries, state.reviewPeriod) }.orEmpty()
            if (savedMoments.isNotEmpty()) {
                item {
                    Text("Your saved moments", style = MaterialTheme.typography.titleLarge, color = primary)
                }
                items(savedMoments, key = { "source:${it.id}" }) { moment ->
                    MomentCard(moment) { selected(moment) }
                }
            }
        }
    }
}

@Composable
private fun InsightCard(insight: app.august.nativejournal.data.Insight, entries: List<Moment>, selected: (Moment) -> Unit, featured: Boolean = false) {
    var expanded by rememberSaveable(insight.title) { mutableStateOf(false) }
    val primary = surfacePrimaryInk()
    val secondary = surfaceSecondaryInk()
    val accent = surfaceAccentInk()
    GlassCard(
        modifier = Modifier.fillMaxWidth(),
        tintColor = if (featured && LocalAugustBlueSurface.current) MaterialTheme.colorScheme.secondary else null,
    ) {
        Column(Modifier.padding(22.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(insight.title, style = MaterialTheme.typography.titleLarge, color = primary)
            Text(insight.takeaway, style = MaterialTheme.typography.bodyLarge, color = primary.copy(alpha = 0.90f))
            TextButton(
                onClick = { expanded = !expanded },
                colors = ButtonDefaults.textButtonColors(contentColor = accent),
            ) { Text(if (expanded) "Hide details" else "Why this reflection?") }
            AnimatedVisibility(
                visible = expanded,
                enter = expandVertically(spring(stiffness = Spring.StiffnessMediumLow)) + fadeIn(),
                exit = shrinkVertically(spring(stiffness = Spring.StiffnessMediumLow)) + fadeOut(),
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    Text(insight.meaning, color = secondary)
                    SourceMoments(insight.sourceIds, entries, selected)
                }
            }
        }
    }
}

@Composable
private fun SourceMoments(ids: List<String>, entries: List<Moment>, selected: (Moment) -> Unit) {
    val primary = surfacePrimaryInk()
    val accent = surfaceAccentInk()
    ids.mapNotNull { id -> entries.find { it.id == id } }.forEach { moment ->
        GlassCard(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(16.dp),
            onClick = { selected(moment) },
        ) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Open source moment", style = MaterialTheme.typography.labelSmall, color = accent)
                Text(moment.memory?.title?.ifBlank { null } ?: moment.content.take(100), style = MaterialTheme.typography.bodyMedium, color = primary)
            }
        }
    }
}

@Composable
fun SettingsScreen(
    state: JournalUiState,
    appearance: (String) -> Unit,
    signOut: () -> Unit,
    checkServices: () -> Unit,
    sync: () -> Unit = {},
) {
    var confirmSignOut by remember { mutableStateOf(false) }
    val server = state.device.connection?.server.orEmpty()
    val syncing = state.loadingMoments || state.loadingTasks
    val primary = surfacePrimaryInk()
    val secondary = surfaceSecondaryInk()
    val accent = surfaceAccentInk()
    Column(
        Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .navigationBarsPadding()
            .padding(22.dp),
        verticalArrangement = Arrangement.spacedBy(22.dp),
    ) {
        AppUpdateCard()
        GlassCard(Modifier.fillMaxWidth()) {
            Column(Modifier.fillMaxWidth().padding(22.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Icon(Icons.Default.Person, null, tint = accent)
                Text(
                    if (state.preview) "Exploring August" else state.device.session?.user?.email.orEmpty(),
                    style = MaterialTheme.typography.titleMedium,
                    color = primary,
                )
                Text(
                    if (state.preview) "You're viewing a sample journal. Connect your August server to start your own."
                    else "Your saved moments follow this account.",
                    color = secondary,
                )
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("Appearance", style = MaterialTheme.typography.titleMedium, color = primary)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("system" to "System", "light" to "Light", "dark" to "Dark").forEach { (value, title) ->
                    val selectedChip = state.device.appearance == value
                    FilterChip(
                        selected = selectedChip,
                        onClick = { appearance(value) },
                        label = { Text(title) },
                        colors = GlassChipColors(),
                        border = glassChipBorder(selectedChip),
                    )
                }
            }
        }
        HorizontalDivider(color = surfaceDividerColor())
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Connected journal", style = MaterialTheme.typography.titleMedium, color = primary)
            Text(
                if (state.preview) "Sample data · no server requests" else server,
                color = secondary,
            )
            if (!state.preview && server.isNotBlank() && server != PUBLIC_JOURNAL) {
                Text(
                    "Connected to a custom server instead of $PUBLIC_JOURNAL. Sign in to the same server on desktop to sync.",
                    style = MaterialTheme.typography.bodySmall,
                    color = secondary,
                )
            }
            if (!state.preview) {
                OutlinedButton(
                    onClick = sync,
                    enabled = !syncing,
                    shape = RoundedCornerShape(999.dp),
                    border = BorderStroke(1.dp, surfaceDividerColor()),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = primary),
                ) {
                    Icon(Icons.Default.Refresh, null, Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(if (syncing) "Syncing…" else "Sync now")
                }
            }
        }
        if (!state.preview) {
            GlassCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    Text("Server status", style = MaterialTheme.typography.titleLarge, color = primary)
                    Text(
                        "Check the services behind your journal, reviews, and connections.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = secondary,
                    )
                    if (state.loadingServices) LinearProgressIndicator(
                        Modifier.fillMaxWidth(),
                        color = accent,
                        trackColor = surfaceTrackColor(),
                    )
                    state.serverStatus?.let { status ->
                        listOf("Journal" to status.journal, "Connections" to status.graph, "Reviews" to status.review).forEach { (label, check) ->
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(
                                    "$label · ${if (check.ready) "Configured" else "Needs attention"}",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = if (check.ready) primary else MaterialTheme.colorScheme.error,
                                )
                                Text(check.message, style = MaterialTheme.typography.bodySmall, color = secondary)
                            }
                        }
                    }
                    state.servicesError?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                    OutlinedButton(
                        onClick = checkServices,
                        enabled = !state.loadingServices,
                        shape = RoundedCornerShape(999.dp),
                        border = BorderStroke(1.dp, surfaceDividerColor()),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = primary),
                    ) { Text("Check services") }
                }
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Privacy & AI control", style = MaterialTheme.typography.titleMedium, color = primary)
            Text(
                "Drafts and sessions are encrypted on this device, and saved notes sync to your authenticated Supabase account so Web and Android stay in sync (not on-device-only). Normal notes are sent to Google Gemini for memory organization. Tap 'No AI' in Quick Capture to save without sending to Gemini. One-tap activity actions never call Gemini, and there is zero silent background monitoring.",
                style = MaterialTheme.typography.bodySmall,
                color = secondary,
            )
            Text(
                "You can export all your data as JSON, review AI interpretations, or manage Google Calendar from Web Settings.",
                style = MaterialTheme.typography.bodySmall,
                color = secondary,
            )
        }
        OutlinedButton(
            onClick = { if (state.preview) signOut() else confirmSignOut = true },
            shape = RoundedCornerShape(999.dp),
            border = BorderStroke(1.dp, surfaceDividerColor()),
            colors = ButtonDefaults.outlinedButtonColors(contentColor = primary),
            modifier = Modifier.fillMaxWidth().height(52.dp),
        ) {
            Icon(Icons.AutoMirrored.Filled.ExitToApp, null, Modifier.size(20.dp))
            Spacer(Modifier.width(10.dp))
            Text(if (state.preview) "Connect my journal" else "Sign out")
        }
        Text(
            "August for Android · ${BuildConfig.VERSION_NAME}\nBuilt with Kotlin & Jetpack Compose",
            style = MaterialTheme.typography.bodySmall,
            color = secondary,
        )
    }
    if (confirmSignOut) AlertDialog(
        onDismissRequest = { confirmSignOut = false },
        title = { Text("Sign out of August?") },
        text = { Text("Your drafts and queued writing stay encrypted on this device for this account. Cached moments will be cleared.") },
        confirmButton = { TextButton(onClick = { confirmSignOut = false; signOut() }) { Text("Sign out") } },
        dismissButton = { TextButton(onClick = { confirmSignOut = false }) { Text("Cancel") } },
    )
}
