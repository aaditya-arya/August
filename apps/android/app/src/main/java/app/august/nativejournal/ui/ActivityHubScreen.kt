package app.august.nativejournal.ui

import android.content.Intent
import androidx.activity.compose.BackHandler
import androidx.core.net.toUri
import androidx.compose.ui.platform.LocalContext
import java.util.UUID
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.Instant
import java.time.temporal.ChronoUnit

private val hubJson = Json { ignoreUnknownKeys = true; coerceInputValues = true }

@Serializable private data class SourceRefDto(
    val noteId: String = "",
    val observationId: String = "",
    val quote: String = "",
    val occurredAt: String = "",
    val writtenAt: String = "",
)

@Serializable private data class EligibilityDto(
    val eligible: Boolean = false,
    val tier: String = "universe_only",
    val reason: String = "",
    val overriddenByUser: Boolean = false,
)

@Serializable private data class SignalsDto(
    val attentionEvents: Int = 0,
    val reportedAttentionCount: Int = 0,
    val progressEvents: Int = 0,
    val outcomeEvents: Int = 0,
)

@Serializable private data class QuickActionDefDto(
    val id: String = "",
    val label: String = "",
    val behavior: String = "interaction",
    val nextState: String? = null,
    val setsVerificationPending: Boolean = false,
    val clearsVerificationPending: Boolean = false,
    val incrementCounter: Boolean = false,
    val requestOptionalNote: Boolean = false,
    val createFollowUp: Boolean = false,
)

@Serializable private data class ShortcutDto(
    val id: String = "",
    val label: String = "",
    val url: String = "",
)

@Serializable private data class ResumeSnapDto(
    val activityId: String = "",
    val name: String = "",
    val nature: String = "ongoing_activity",
    val userRelation: String = "pursuing",
    val lifecycle: String = "active",
    val pinned: Boolean = false,
    val hiddenFromHome: Boolean = false,
    val excludedFromDiscovery: Boolean = false,
    val icon: String? = null,
    val color: String? = null,
    val todayActionSummary: String? = null,
    val gapDays: Int? = null,
    val lastSummary: String = "",
    val unresolvedIssueCount: Int = 0,
    val quickActions: List<String> = emptyList(),
    val quickActionDefs: List<QuickActionDefDto> = emptyList(),
)

@Serializable private data class AttentionDto(
    val id: String = "",
    val activityId: String = "",
    val activityName: String = "",
    val kind: String = "",
    val title: String = "",
    val summary: String = "",
    val why: String = "",
    val sources: List<SourceRefDto> = emptyList(),
)

@Serializable private data class DiscoveryDto(
    val id: String = "",
    val activityId: String = "",
    val title: String = "",
    val kind: String = "",
    val summary: String = "",
    val why: String = "",
    val at: String = "",
    val sources: List<SourceRefDto> = emptyList(),
)

@Serializable private data class DevItemDto(
    val activityId: String = "",
    val activityName: String = "",
    val kind: String = "",
    val summary: String = "",
    val at: String = "",
)

@Serializable private data class DevsDto(val items: List<DevItemDto> = emptyList())

@Serializable private data class ProgressComparisonDto(
    val earlierLabel: String = "",
    val earlierText: String = "",
    val nowLabel: String = "",
    val nowText: String = "",
)

@Serializable private data class ProgressHighlightDto(
    val id: String = "",
    val activityId: String = "",
    val activityName: String = "",
    val kind: String = "",
    val headline: String = "",
    val comparison: ProgressComparisonDto? = null,
    val at: String = "",
)

@Serializable private data class LifeSnapDto(
    val pinnedActivities: List<ResumeSnapDto> = emptyList(),
    val ongoingActivities: List<ResumeSnapDto> = emptyList(),
    val responsibilities: List<ResumeSnapDto> = emptyList(),
    val finiteTasks: List<ResumeSnapDto> = emptyList(),
    val attentionItems: List<AttentionDto> = emptyList(),
    val discoveries: List<DiscoveryDto> = emptyList(),
    val progressHighlights: List<ProgressHighlightDto> = emptyList(),
    val universeEntityCount: Int = 0,
)

@Serializable private data class OverviewRespDto(
    val snapshot: LifeSnapDto = LifeSnapDto(),
    val developments: DevsDto = DevsDto(),
    val sample: Boolean = false,
)

@Serializable private data class ActivityItemDto(
    val id: String = "",
    val name: String = "",
    val kind: String = "",
    val nature: String = "ongoing_activity",
    val userRelation: String = "observing",
    val eligibility: EligibilityDto = EligibilityDto(),
    val lifecycle: String = "active",
    val inactivityNote: String? = null,
    val pinned: Boolean = false,
    val quickActions: List<String> = emptyList(),
    val suggestedQuickActions: List<String> = emptyList(),
    val currentState: String = "",
    val readableSummary: String = "",
    val signals: SignalsDto = SignalsDto(),
)

@Serializable private data class ActivitiesRespDto(val activities: List<ActivityItemDto> = emptyList())

@Serializable private data class HistoryEntryDto(
    val observationId: String = "",
    val occurredAt: String = "",
    val role: String = "mention",
    val eventCategory: String? = null,
    val status: String = "",
    val summary: String = "",
    val attentionCount: Int? = null,
    val progress: Boolean = false,
    val outcome: Boolean = false,
    val source: SourceRefDto = SourceRefDto(),
)

@Serializable private data class ProgressNodeDto(
    val id: String = "",
    val label: String = "",
    val state: String = "confirmed",
    val at: String = "",
)

@Serializable private data class ProgressPeriodBucketDto(
    val interactions: Int = 0,
    val progress: Int = 0,
    val milestones: Int = 0,
    val outcomes: Int = 0,
    val decisions: Int = 0,
    val effort: Int = 0,
)

@Serializable private data class ProgressPeriodsDto(
    val today: ProgressPeriodBucketDto = ProgressPeriodBucketDto(),
    val week: ProgressPeriodBucketDto = ProgressPeriodBucketDto(),
    val month: ProgressPeriodBucketDto = ProgressPeriodBucketDto(),
)

@Serializable private data class ActionBreakdownDto(
    val label: String = "",
    val today: Int = 0,
    val week: Int = 0,
    val month: Int = 0,
    val total: Int = 0,
)

@Serializable private data class ProgressTotalsDto(
    val milestones: Int = 0,
    val progressEvents: Int = 0,
    val outcomes: Int = 0,
    val decisions: Int = 0,
    val effortSessions: Int = 0,
    val openIssues: Int = 0,
)

@Serializable private data class ProgressProfileDto(
    val visualStyle: String = "continuous_pulse",
    val journeyNodes: List<ProgressNodeDto> = emptyList(),
    val periods: ProgressPeriodsDto = ProgressPeriodsDto(),
    val actionBreakdown: List<ActionBreakdownDto> = emptyList(),
    val practiceDays: List<String> = emptyList(),
    val totals: ProgressTotalsDto = ProgressTotalsDto(),
)

@Serializable private data class QuickActionLogRespDto(
    val acknowledgement: String? = null,
    val isMajorMilestone: Boolean = false,
)

@Serializable private data class FullActivityDto(
    val id: String = "",
    val name: String = "",
    val nature: String = "ongoing_activity",
    val userRelation: String = "pursuing",
    val eligibility: EligibilityDto = EligibilityDto(),
    val lifecycle: String = "active",
    val inactivityNote: String? = null,
    val pinned: Boolean = false,
    val hiddenFromHome: Boolean = false,
    val excludedFromDiscovery: Boolean = false,
    val icon: String? = null,
    val color: String? = null,
    val todayActionSummary: String? = null,
    val shortcuts: List<ShortcutDto> = emptyList(),
    val quickActions: List<String> = emptyList(),
    val quickActionDefs: List<QuickActionDefDto> = emptyList(),
    val suggestedQuickActions: List<String> = emptyList(),
    val suggestedQuickActionDefs: List<QuickActionDefDto> = emptyList(),
    val currentState: String = "",
    val signals: SignalsDto = SignalsDto(),
    val history: List<HistoryEntryDto> = emptyList(),
)

@Serializable private data class SummaryBlockDto(val summary: String = "")
@Serializable private data class PlannedNextDto(
    val status: String = "unspecified",
    val summary: String? = null,
    val note: String = "",
)
@Serializable private data class SuggestionDto(val text: String = "")
@Serializable private data class ResumeCtxDto(
    val lastDoing: SummaryBlockDto? = null,
    val lastAccomplished: SummaryBlockDto? = null,
    val why: SummaryBlockDto? = null,
    val plannedNext: PlannedNextDto = PlannedNextDto(),
    val notWorking: List<SummaryBlockDto> = emptyList(),
    val suggestions: List<SuggestionDto> = emptyList(),
)
@Serializable private data class ChildActivityDto(val id: String = "", val name: String = "", val lifecycle: String = "", val currentState: String = "")
@Serializable private data class ActivityDetailRespDto(
    val activity: FullActivityDto = FullActivityDto(),
    val parent: ChildActivityDto? = null,
    val children: List<ChildActivityDto> = emptyList(),
    val resumeContext: ResumeCtxDto? = null,
    val progressProfile: ProgressProfileDto? = null,
)

@Serializable private data class GlobalHistEntryDto(
    val id: String = "",
    val activityId: String = "",
    val activityName: String = "",
    val role: String = "",
    val day: String = "",
    val occurredAt: String = "",
    val summary: String = "",
    val attentionCount: Int? = null,
    val progress: Boolean = false,
    val outcome: Boolean = false,
    val source: SourceRefDto = SourceRefDto(),
)
@Serializable private data class BgNoteDto(
    val noteId: String = "",
    val day: String = "",
    val occurredAt: String = "",
    val subjectCount: Int = 0,
    val subjectNames: List<String> = emptyList(),
    val activityIds: List<String> = emptyList(),
    val quote: String = "",
)
@Serializable private data class DayHistDto(
    val day: String = "",
    val count: Int = 0,
    val eventCount: Int = 0,
    val entries: List<GlobalHistEntryDto> = emptyList(),
    val backgroundNotes: List<BgNoteDto> = emptyList(),
)
@Serializable private data class GlobalHistRespDto(
    val totalCount: Int = 0,
    val eventCount: Int = 0,
    val backgroundNoteCount: Int = 0,
    val days: List<DayHistDto> = emptyList(),
)
@Serializable private data class DiscoverRespDto(val items: List<DiscoveryDto> = emptyList())
@Serializable private data class MemoryMatchDto(val activityId: String = "", val name: String = "", val nature: String = "", val lifecycle: String = "", val excerpt: String = "")
@Serializable private data class MemoriesRespDto(val matches: List<MemoryMatchDto> = emptyList())

internal enum class HubSection(val label: String) {
    Overview("Home"),
    Activities("Activities"),
    History("Timeline"),
    Discover("Discover"),
    Search("Search"),
}

@Composable
internal fun ActivityHubScreen(
    preview: Boolean,
    fetchView: suspend (String, Map<String, String>) -> String,
    mutate: suspend (String, String, String) -> String,
    quickLog: suspend (String, String) -> Unit,
    initialSection: HubSection = HubSection.Overview,
    showSectionTabs: Boolean = false,
) {
    val scope = rememberCoroutineScope()
    var section by remember(initialSection) { mutableStateOf(initialSection) }
    var selectedActivityId by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var notice by remember { mutableStateOf<String?>(null) }
    var showAllAttention by remember { mutableStateOf(false) }

    var overview by remember { mutableStateOf<OverviewRespDto?>(null) }
    var activities by remember { mutableStateOf<List<ActivityItemDto>>(emptyList()) }
    var history by remember { mutableStateOf<GlobalHistRespDto?>(null) }
    var discoveries by remember { mutableStateOf<List<DiscoveryDto>>(emptyList()) }
    var detail by remember { mutableStateOf<ActivityDetailRespDto?>(null) }
    var searchQuery by remember { mutableStateOf("") }
    var searchMatches by remember { mutableStateOf<List<MemoryMatchDto>>(emptyList()) }
    var showAllEntities by remember { mutableStateOf(false) }
    var historyRange by remember { mutableStateOf("week") }

    fun loadCurrent() {
        if (preview) return
        scope.launch {
            busy = true
            error = null
            try {
                val activeId = selectedActivityId
                if (activeId != null) {
                    detail = hubJson.decodeFromString(fetchView("activity", mapOf("id" to activeId)))
                } else when (section) {
                    HubSection.Overview -> overview = hubJson.decodeFromString(fetchView("overview", mapOf("days" to "14")))
                    HubSection.Activities -> activities = hubJson.decodeFromString<ActivitiesRespDto>(fetchView("activities", mapOf("includeArchived" to "1"))).activities
                    HubSection.History -> {
                        val params = mutableMapOf("limit" to "200")
                        val now = Instant.now()
                        when (historyRange) {
                            "today" -> params["from"] = now.toString().take(10) + "T00:00:00Z"
                            "week" -> params["from"] = now.minus(7, ChronoUnit.DAYS).toString()
                            "month" -> params["from"] = now.minus(30, ChronoUnit.DAYS).toString()
                            "year" -> params["from"] = now.minus(365, ChronoUnit.DAYS).toString()
                        }
                        history = hubJson.decodeFromString(fetchView("activity_history", params))
                    }
                    HubSection.Discover -> discoveries = hubJson.decodeFromString<DiscoverRespDto>(fetchView("discoveries", emptyMap())).items
                    HubSection.Search -> if (searchQuery.isNotBlank()) {
                        searchMatches = hubJson.decodeFromString<MemoriesRespDto>(fetchView("memories", mapOf("q" to searchQuery.trim(), "limit" to "15"))).matches
                    }
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = e.message ?: "Could not load your life hub."
            } finally {
                busy = false
            }
        }
    }

    LaunchedEffect(section, selectedActivityId, preview, historyRange) { loadCurrent() }
    BackHandler(selectedActivityId != null) { selectedActivityId = null; detail = null }

    fun runAction(action: String, target: String, value: String, toast: String? = null) {
        if (preview || busy) return
        scope.launch {
            busy = true
            error = null
            try {
                val raw = mutate(action, target, value)
                val serverAck = if (action == "quick_action_log") {
                    runCatching { hubJson.decodeFromString<QuickActionLogRespDto>(raw).acknowledgement }
                        .getOrNull()
                        ?.takeIf { it.isNotBlank() }
                } else null
                val finalToast = serverAck ?: toast
                if (finalToast != null) notice = finalToast
                loadCurrent()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = e.message ?: "Could not save that change."
                busy = false
            }
        }
    }

    if (selectedActivityId != null) {
        ActivityDetailPane(
            detail = detail,
            busy = busy,
            error = error,
            notice = notice,
            onBack = { selectedActivityId = null; detail = null },
            onRefresh = ::loadCurrent,
            onOpenChild = { selectedActivityId = it },
            onAction = ::runAction,
            onQuickTap = { activityId, actionDef, optionalNote ->
                val payload = buildJsonObject {
                    put("actionId", actionDef.id)
                    put("label", actionDef.label)
                    put("behavior", actionDef.behavior)
                    actionDef.nextState?.let { put("nextState", it) }
                    if (actionDef.setsVerificationPending) put("setsVerificationPending", true)
                    if (actionDef.clearsVerificationPending) put("clearsVerificationPending", true)
                    if (actionDef.incrementCounter) put("incrementCounter", true)
                    if (actionDef.createFollowUp) put("createFollowUp", true)
                    if (optionalNote.isNotBlank()) put("note", optionalNote.trim())
                    put("eventId", "android-qa-${UUID.randomUUID()}")
                    put("occurredAt", Instant.now().toString())
                }.toString()
                runAction("quick_action_log", activityId, payload, "Logged \"${actionDef.label}\"")
            },
        )
        return
    }

    var showCreateDialog by remember { mutableStateOf(false) }
    if (showCreateDialog) {
        var newName by remember { mutableStateOf("") }
        var newDesc by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showCreateDialog = false },
            title = { Text("New activity", style = MaterialTheme.typography.titleLarge) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(newName, { newName = it }, label = { Text("Activity name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(newDesc, { newDesc = it }, label = { Text("Short description (optional)") }, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                Button(
                    enabled = newName.isNotBlank() && !preview,
                    onClick = {
                        val payload = buildJsonObject {
                            put("name", newName.trim())
                            put("description", newDesc.trim())
                            put("nature", "project")
                        }.toString()
                        showCreateDialog = false
                        runAction("create_activity", "", payload, "Created ${newName.trim()}")
                    },
                ) { Text("Create") }
            },
            dismissButton = { TextButton({ showCreateDialog = false }) { Text("Cancel") } },
        )
    }

    LazyColumn(
        contentPadding = PaddingValues(18.dp, 8.dp, 18.dp, 112.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text(section.label, style = MaterialTheme.typography.headlineLarge, color = surfacePrimaryInk())
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (section == HubSection.Activities && !preview) {
                        FilledTonalButton(onClick = { showCreateDialog = true }, contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)) {
                            Icon(Icons.Default.Add, null, Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("New", fontSize = 12.sp)
                        }
                    }
                    IconButton(onClick = ::loadCurrent, enabled = !busy) {
                        Icon(Icons.Default.Refresh, "Refresh", tint = surfacePrimaryInk())
                    }
                }
            }
        }
        if (showSectionTabs) {
            item {
                Row(
                    Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    HubSection.entries.forEach { tab ->
                        FilterChip(
                            selected = section == tab,
                            onClick = { section = tab; notice = null },
                            label = { Text(tab.label, fontSize = 12.sp) },
                            colors = GlassChipColors(),
                            border = glassChipBorder(section == tab),
                        )
                    }
                }
            }
        }
        if (preview) {
            item {
                GlassCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Sign in to use your live Activity Hub", style = MaterialTheme.typography.titleMedium, color = surfacePrimaryInk())
                        Text("Your real ongoing activities, Needs Your Attention items, 1-tap quick actions, global history, and personal discoveries sync directly with your August account.", style = MaterialTheme.typography.bodyMedium, color = surfaceSecondaryInk())
                    }
                }
            }
            return@LazyColumn
        }
        if (busy) item { LinearProgressIndicator(Modifier.fillMaxWidth()) }
        notice?.let { msg ->
            item { Text(msg, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary) }
        }
        error?.let { msg ->
            item { Text(msg, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error) }
        }

        when (section) {
            HubSection.Overview -> {
                val snap = overview?.snapshot
                if (snap != null) {
                    // B. Meaningful Progress (grounded wins + before/after comparisons)
                    if (snap.progressHighlights.isNotEmpty()) {
                        item {
                            Text("Meaningful progress", style = MaterialTheme.typography.titleMedium, color = surfacePrimaryInk())
                        }
                        items(snap.progressHighlights.take(3), key = { it.id }) { prog ->
                            GlassCard(Modifier.fillMaxWidth(), onClick = { selectedActivityId = prog.activityId }) {
                                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text(prog.activityName, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
                                    val cmp = prog.comparison
                                    if (cmp != null) {
                                        Text("${cmp.earlierLabel}: ${cmp.earlierText}", style = MaterialTheme.typography.bodySmall, color = surfaceSecondaryInk())
                                        Text("${cmp.nowLabel}: ${cmp.nowText}", style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium), color = surfacePrimaryInk())
                                    } else {
                                        Text(prog.headline, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium), color = surfacePrimaryInk())
                                    }
                                }
                            }
                        }
                    }

                    // C. Needs Your Attention (max 3 initially with View all)
                    if (snap.attentionItems.isNotEmpty()) {
                        val visibleAttn = if (showAllAttention) snap.attentionItems else snap.attentionItems.take(3)
                        item {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text("Needs your attention", style = MaterialTheme.typography.titleMedium, color = surfacePrimaryInk())
                                if (snap.attentionItems.size > 3) {
                                    TextButton({ showAllAttention = !showAllAttention }) {
                                        Text(if (showAllAttention) "Show fewer" else "View all (${snap.attentionItems.size})", fontSize = 12.sp)
                                    }
                                }
                            }
                        }
                        items(visibleAttn, key = { it.id }) { attn ->
                            var showSrc by remember(attn.id) { mutableStateOf(false) }
                            val isVerify = attn.kind == "verification_pending"
                            val isPlan = attn.kind == "commitment_followup" || attn.kind == "return_intention"
                            GlassCard(Modifier.fillMaxWidth()) {
                                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text(attn.activityName, style = MaterialTheme.typography.titleMedium, color = surfacePrimaryInk())
                                    Text(attn.summary, style = MaterialTheme.typography.bodyMedium, color = surfacePrimaryInk(), maxLines = 2, overflow = TextOverflow.Ellipsis)
                                    if (showSrc) {
                                        attn.sources.forEach { src ->
                                            Text("“${src.quote}”", style = MaterialTheme.typography.bodySmall, color = surfaceMutedInk())
                                        }
                                    }
                                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                        if (isPlan) {
                                            TextButton({ selectedActivityId = attn.activityId }) { Text("Continue", fontSize = 12.sp) }
                                        } else {
                                            TextButton({ runAction("attention_state", attn.id, "resolved", if (isVerify) "Marked tested" else "Resolved") }) {
                                                Text(if (isVerify) "Mark tested" else "Resolve", fontSize = 12.sp)
                                            }
                                            TextButton({ selectedActivityId = attn.activityId }) { Text("Open", fontSize = 12.sp) }
                                        }
                                        TextButton({
                                            val defer = Instant.now().plus(3, ChronoUnit.DAYS).toString()
                                            runAction("attention_state", attn.id, "deferred:$defer", "Deferred")
                                        }) { Text(if (isPlan) "Defer" else "Later", fontSize = 12.sp) }
                                        TextButton({ showSrc = !showSrc }) { Text(if (showSrc) "Hide" else "Source", fontSize = 12.sp) }
                                    }
                                }
                            }
                        }
                    }

                    // D. My Current Activities (compact, 1-3 quick actions, zero technical metadata)
                    val featured = (snap.pinnedActivities + snap.ongoingActivities).distinctBy { it.activityId }
                    if (featured.isNotEmpty()) {
                        item {
                            Text("My current activities", style = MaterialTheme.typography.titleMedium, color = surfacePrimaryInk())
                        }
                        items(featured.take(6), key = { it.activityId }) { act ->
                            GlassCard(Modifier.fillMaxWidth(), onClick = { selectedActivityId = act.activityId }) {
                                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Text(
                                            (if (act.pinned) "★ " else "") + act.name,
                                            style = MaterialTheme.typography.titleMedium,
                                            color = surfacePrimaryInk(),
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                            modifier = Modifier.weight(1f),
                                        )
                                        act.gapDays?.let { g ->
                                            Text(if (g == 0) "Today" else if (g == 1) "Yesterday" else "${g}d ago", style = MaterialTheme.typography.bodySmall, color = surfaceMutedInk())
                                        }
                                    }
                                    Text(act.lastSummary, style = MaterialTheme.typography.bodyMedium, color = surfaceSecondaryInk(), maxLines = 2, overflow = TextOverflow.Ellipsis)
                                    val pills = act.quickActionDefs.ifEmpty {
                                        act.quickActions.map { QuickActionDefDto(id = it.lowercase(), label = it) }
                                    }
                                    if (pills.isNotEmpty()) {
                                        Row(
                                            Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                                        ) {
                                            pills.take(3).forEach { def ->
                                                AssistChip(
                                                    onClick = {
                                                        val payload = buildJsonObject {
                                                            put("actionId", def.id)
                                                            put("label", def.label)
                                                            put("behavior", def.behavior)
                                                            def.nextState?.let { put("nextState", it) }
                                                            if (def.setsVerificationPending) put("setsVerificationPending", true)
                                                            if (def.clearsVerificationPending) put("clearsVerificationPending", true)
                                                            if (def.incrementCounter) put("incrementCounter", true)
                                                            put("eventId", "android-home-qa-${UUID.randomUUID()}")
                                                            put("occurredAt", Instant.now().toString())
                                                        }.toString()
                                                        runAction("quick_action_log", act.activityId, payload, "Logged \"${def.label}\" for ${act.name}")
                                                    },
                                                    label = { Text(def.label, fontSize = 12.sp) },
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    } else if (snap.attentionItems.isEmpty() && snap.progressHighlights.isEmpty()) {
                        item {
                            var onboardInput by remember { mutableStateOf("") }
                            var proposedName by remember { mutableStateOf<String?>(null) }
                            var skipped by remember { mutableStateOf(false) }
                            if (!skipped) {
                                GlassCard(Modifier.fillMaxWidth()) {
                                    Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                            Text("What are you working on?", style = MaterialTheme.typography.titleMedium, color = surfacePrimaryInk())
                                            TextButton({ skipped = true }) { Text("Skip", fontSize = 12.sp) }
                                        }
                                        Text(
                                            "Optional — share one thing, or continue without personalization. August never asks for your background.",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = surfaceSecondaryInk(),
                                        )
                                        val suggested = proposedName
                                        if (suggested == null) {
                                            OutlinedTextField(
                                                value = onboardInput,
                                                onValueChange = { onboardInput = it },
                                                placeholder = { Text("e.g. Building an operating system…", fontSize = 13.sp) },
                                                singleLine = true,
                                                modifier = Modifier.fillMaxWidth(),
                                                colors = GlassFieldColors(),
                                            )
                                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                Button(
                                                    enabled = onboardInput.isNotBlank() && !busy,
                                                    onClick = {
                                                        val raw = onboardInput.trim().trimEnd('.', '!', '?')
                                                        val stripped = raw.replace(Regex("^(?i)(i'm|i am)?\\s*(building|developing|creating|working on|learning|making)\\s+(a|an|the|my)?\\s*"), "").trim()
                                                        val titled = stripped.split(Regex("\\s+")).filter { it.isNotBlank() }
                                                            .joinToString(" ") { w -> w.replaceFirstChar { it.uppercase() } }
                                                        proposedName = if (raw.contains(Regex("(?i)\\b(building|developing)\\s+(a|an)\\b")) && !titled.endsWith("Project", true)) {
                                                            "$titled Project"
                                                        } else {
                                                            titled.ifBlank { "New Activity" }
                                                        }
                                                    },
                                                ) { Text("Continue", fontSize = 12.sp) }
                                                TextButton({ skipped = true }) { Text("Continue without personalization", fontSize = 12.sp) }
                                            }
                                        } else {
                                            Text("Would you like to track this?", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
                                            OutlinedTextField(
                                                value = suggested,
                                                onValueChange = { proposedName = it },
                                                label = { Text("Activity name") },
                                                singleLine = true,
                                                modifier = Modifier.fillMaxWidth(),
                                                colors = GlassFieldColors(),
                                            )
                                            Text("Actions: Worked on it · Progress · Issue", style = MaterialTheme.typography.bodySmall, color = surfaceMutedInk())
                                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                Button(
                                                    enabled = suggested.isNotBlank() && !busy,
                                                    onClick = {
                                                        val payload = buildJsonObject {
                                                            put("name", suggested.trim())
                                                            put("description", onboardInput.trim())
                                                            put("nature", "project")
                                                        }.toString()
                                                        proposedName = null
                                                        onboardInput = ""
                                                        runAction("create_activity", "", payload, "Started tracking ${suggested.trim()}")
                                                    },
                                                ) { Text("Start tracking", fontSize = 12.sp) }
                                                TextButton({ proposedName = null }) { Text("Back", fontSize = 12.sp) }
                                                TextButton({ skipped = true }) { Text("Skip", fontSize = 12.sp) }
                                            }
                                        }
                                    }
                                }
                            } else {
                                GlassCard(Modifier.fillMaxWidth()) {
                                    Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Text("Ready whenever you are.", style = MaterialTheme.typography.titleMedium, color = surfacePrimaryInk())
                                        Text("Tap + below to capture a thought, or add an activity in My World.", style = MaterialTheme.typography.bodyMedium, color = surfaceSecondaryInk())
                                    }
                                }
                            }
                        }
                    }

                    // E. Personal Discovery (1-2 meaningful memories only; omitted if empty)
                    if (snap.discoveries.isNotEmpty()) {
                        item {
                            Text("From your memory", style = MaterialTheme.typography.titleMedium, color = surfacePrimaryInk())
                        }
                        items(snap.discoveries.take(2), key = { it.id }) { d ->
                            GlassCard(Modifier.fillMaxWidth(), onClick = { selectedActivityId = d.activityId }) {
                                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Text(d.title, style = MaterialTheme.typography.titleSmall, color = surfacePrimaryInk())
                                    Text(d.summary, style = MaterialTheme.typography.bodySmall, color = surfaceSecondaryInk(), maxLines = 2, overflow = TextOverflow.Ellipsis)
                                    Text(d.why, style = MaterialTheme.typography.labelSmall, color = surfaceMutedInk())
                                }
                            }
                        }
                    }
                }
            }

            HubSection.Activities -> {
                item {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = !showAllEntities,
                            onClick = { showAllEntities = false },
                            label = { Text("Ongoing (${activities.count { it.eligibility.eligible }})", fontSize = 12.sp) },
                            colors = GlassChipColors(),
                            border = glassChipBorder(!showAllEntities),
                        )
                        FilterChip(
                            selected = showAllEntities,
                            onClick = { showAllEntities = true },
                            label = { Text("All Universe (${activities.size})", fontSize = 12.sp) },
                            colors = GlassChipColors(),
                            border = glassChipBorder(showAllEntities),
                        )
                    }
                }
                val filtered = activities.filter { if (showAllEntities) true else it.eligibility.eligible }
                items(filtered, key = { it.id }) { a ->
                    GlassCard(Modifier.fillMaxWidth(), onClick = { selectedActivityId = a.id }) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text((if (a.pinned) "★ " else "") + a.name, style = MaterialTheme.typography.titleMedium, color = surfacePrimaryInk(), modifier = Modifier.weight(1f))
                                Text(a.lifecycle, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                            }
                            Text(a.readableSummary, style = MaterialTheme.typography.bodySmall, color = surfaceSecondaryInk(), maxLines = 2, overflow = TextOverflow.Ellipsis)
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                TextButton({ runAction(if (a.pinned) "unpin" else "pin", a.id, "pin") }) { Text(if (a.pinned) "Unpin" else "Pin", fontSize = 11.sp) }
                                TextButton({ runAction(if (a.eligibility.eligible) "demote" else "promote", a.id, "toggle") }) {
                                    Text(if (a.eligibility.eligible) "Universe only" else "Show on Home", fontSize = 11.sp)
                                }
                                TextButton({ runAction(if (a.lifecycle == "paused") "resume" else "pause", a.id, "pause") }) {
                                    Text(if (a.lifecycle == "paused") "Resume" else "Pause", fontSize = 11.sp)
                                }
                            }
                        }
                    }
                }
            }

            HubSection.History -> {
                item {
                    Row(
                        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        listOf(
                            "today" to "Today",
                            "week" to "This week",
                            "month" to "This month",
                            "year" to "This year",
                            "all" to "All time",
                        ).forEach { (key, label) ->
                            FilterChip(
                                selected = historyRange == key,
                                onClick = { historyRange = key },
                                label = { Text(label, fontSize = 12.sp) },
                                colors = GlassChipColors(),
                                border = glassChipBorder(historyRange == key),
                            )
                        }
                    }
                }
                val groups = history?.days.orEmpty()
                if (groups.isEmpty()) {
                    item { Text("No recorded activity history for this time range.", style = MaterialTheme.typography.bodyMedium, color = surfaceSecondaryInk()) }
                } else {
                    groups.forEach { dayGroup ->
                        item(key = "hdr-${dayGroup.day}") {
                            val labelParts = buildList {
                                add("${dayGroup.entries.size} ${if (dayGroup.entries.size == 1) "event" else "events"}")
                                if (dayGroup.backgroundNotes.isNotEmpty()) {
                                    add("${dayGroup.backgroundNotes.size} journal ${if (dayGroup.backgroundNotes.size == 1) "entry" else "entries"}")
                                }
                            }.joinToString(" · ")
                            Text("${dayGroup.day} · $labelParts", style = MaterialTheme.typography.titleMedium, color = surfacePrimaryInk())
                        }
                        items(dayGroup.backgroundNotes, key = { "bg-${it.noteId}" }) { bn ->
                            var expanded by remember(bn.noteId) { mutableStateOf(false) }
                            GlassCard(Modifier.fillMaxWidth(), onClick = { expanded = !expanded }) {
                                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text(
                                            "1 journal entry · ${bn.subjectCount} understood ${if (bn.subjectCount == 1) "subject" else "subjects"}",
                                            style = MaterialTheme.typography.titleSmall,
                                            color = surfacePrimaryInk(),
                                        )
                                        Text(if (expanded) "Hide" else "Show", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                                    }
                                    if (expanded) {
                                        Text(bn.subjectNames.joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = surfaceSecondaryInk())
                                        if (bn.quote.isNotBlank()) {
                                            Text("“${bn.quote}”", style = MaterialTheme.typography.bodySmall, color = surfaceMutedInk())
                                        }
                                    }
                                }
                            }
                        }
                        items(dayGroup.entries, key = { it.id }) { e ->
                            var showSrc by remember(e.id) { mutableStateOf(false) }
                            GlassCard(Modifier.fillMaxWidth(), onClick = { selectedActivityId = e.activityId }) {
                                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text(e.activityName, style = MaterialTheme.typography.titleSmall, color = surfacePrimaryInk())
                                        Text(
                                            e.role + (if ((e.attentionCount ?: 0) > 1) " · ×${e.attentionCount}" else ""),
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.primary,
                                        )
                                    }
                                    Text(e.summary, style = MaterialTheme.typography.bodySmall, color = surfaceSecondaryInk())
                                    if (showSrc) Text("“${e.source.quote}”", style = MaterialTheme.typography.bodySmall, color = surfaceMutedInk())
                                    TextButton({ showSrc = !showSrc }, contentPadding = PaddingValues(0.dp)) {
                                        Text(if (showSrc) "Hide source" else "Show source", fontSize = 11.sp)
                                    }
                                }
                            }
                        }
                    }
                }
            }

            HubSection.Discover -> {
                if (discoveries.isEmpty()) {
                    item { Text("No discoveries yet. August never fabricates filler — keep writing and older memories will surface here.", style = MaterialTheme.typography.bodyMedium, color = surfaceSecondaryInk()) }
                } else {
                    items(discoveries, key = { it.id }) { d ->
                        var showSrc by remember(d.id) { mutableStateOf(false) }
                        GlassCard(Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(d.kind.replace("_", " ").uppercase(), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                                Text(d.title, style = MaterialTheme.typography.titleMedium, color = surfacePrimaryInk())
                                Text(d.summary, style = MaterialTheme.typography.bodyMedium, color = surfacePrimaryInk())
                                Text(d.why, style = MaterialTheme.typography.bodySmall, color = surfaceSecondaryInk())
                                if (showSrc) {
                                    d.sources.forEach { s -> Text("“${s.quote}”", style = MaterialTheme.typography.bodySmall, color = surfaceMutedInk()) }
                                }
                                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                    TextButton({ showSrc = !showSrc }) { Text(if (showSrc) "Hide source" else "Show source", fontSize = 11.sp) }
                                    TextButton({ selectedActivityId = d.activityId }) { Text("Revisit", fontSize = 11.sp) }
                                    TextButton({ runAction("discovery_feedback", d.id, "save", "Saved discovery") }) { Text("Save", fontSize = 11.sp) }
                                    TextButton({ runAction("discovery_feedback", d.id, "not_relevant", "Hidden") }) { Text("Not relevant", fontSize = 11.sp) }
                                }
                            }
                        }
                    }
                }
            }

            HubSection.Search -> {
                item {
                    OutlinedTextField(
                        value = searchQuery,
                        onValueChange = { searchQuery = it },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("Search activities, decisions, entities…") },
                        trailingIcon = {
                            IconButton(onClick = ::loadCurrent) { Icon(Icons.Default.Search, "Search") }
                        },
                        singleLine = true,
                        colors = GlassFieldColors(),
                    )
                }
                items(searchMatches, key = { it.activityId }) { m ->
                    GlassCard(Modifier.fillMaxWidth(), onClick = { selectedActivityId = m.activityId }) {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(m.name, style = MaterialTheme.typography.titleMedium, color = surfacePrimaryInk())
                                Text(m.lifecycle, style = MaterialTheme.typography.labelSmall, color = surfaceMutedInk())
                            }
                            Text(m.excerpt, style = MaterialTheme.typography.bodySmall, color = surfaceSecondaryInk(), maxLines = 2, overflow = TextOverflow.Ellipsis)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ActivityDetailPane(
    detail: ActivityDetailRespDto?,
    busy: Boolean,
    error: String?,
    notice: String?,
    onBack: () -> Unit,
    onRefresh: () -> Unit,
    onOpenChild: (String) -> Unit,
    onAction: (String, String, String, String?) -> Unit,
    onQuickTap: (String, QuickActionDefDto, String) -> Unit,
) {
    val context = LocalContext.current
    var customAction by remember { mutableStateOf("") }
    var editingActions by remember { mutableStateOf(false) }
    var manageOpen by remember { mutableStateOf(false) }
    var pendingNoteAction by remember { mutableStateOf<QuickActionDefDto?>(null) }
    var optionalNote by remember { mutableStateOf("") }

    pendingNoteAction?.let { actionDef ->
        val actId = detail?.activity?.id.orEmpty()
        AlertDialog(
            onDismissRequest = { pendingNoteAction = null },
            title = { Text(actionDef.label, style = MaterialTheme.typography.titleLarge) },
            text = {
                OutlinedTextField(
                    value = optionalNote,
                    onValueChange = { optionalNote = it },
                    label = { Text("Details (optional: company, link, or note)") },
                    modifier = Modifier.fillMaxWidth(),
                )
            },
            confirmButton = {
                Button(onClick = {
                    val note = optionalNote
                    pendingNoteAction = null
                    optionalNote = ""
                    if (actId.isNotBlank()) onQuickTap(actId, actionDef, note)
                }) { Text(if (optionalNote.isBlank()) "Log now" else "Save") }
            },
            dismissButton = {
                TextButton({ pendingNoteAction = null }) { Text("Cancel") }
            },
        )
    }

    LazyColumn(
        contentPadding = PaddingValues(18.dp, 8.dp, 18.dp, 112.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                TextButton(onClick = onBack) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, null, Modifier.size(18.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Back")
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = onRefresh, enabled = !busy) { Icon(Icons.Default.Refresh, "Refresh", tint = surfacePrimaryInk()) }
                    Box {
                        TextButton(onClick = { manageOpen = true }) { Text("Manage", fontSize = 13.sp) }
                        val act = detail?.activity
                        if (act != null) {
                            DropdownMenu(expanded = manageOpen, onDismissRequest = { manageOpen = false }) {
                                DropdownMenuItem(
                                    text = { Text(if (act.pinned) "Unpin from Home" else "Pin to Home") },
                                    onClick = { manageOpen = false; onAction(if (act.pinned) "unpin" else "pin", act.id, "pin", null) },
                                )
                                DropdownMenuItem(
                                    text = { Text(if (act.hiddenFromHome) "Show on Home again" else "Hide from Home (sensitive)") },
                                    onClick = {
                                        manageOpen = false
                                        onAction(
                                            "hide_from_home",
                                            act.id,
                                            if (act.hiddenFromHome) "off" else "on",
                                            if (act.hiddenFromHome) "Visible on Home again" else "Hidden from Home",
                                        )
                                    },
                                )
                                DropdownMenuItem(
                                    text = { Text(if (act.excludedFromDiscovery) "Include in Discover" else "Exclude from Discover") },
                                    onClick = {
                                        manageOpen = false
                                        onAction(
                                            "exclude_discovery",
                                            act.id,
                                            if (act.excludedFromDiscovery) "off" else "on",
                                            if (act.excludedFromDiscovery) "Included in Discover" else "Excluded from Discover",
                                        )
                                    },
                                )
                                DropdownMenuItem(
                                    text = { Text(if (act.lifecycle == "paused") "Resume" else "Pause for now") },
                                    onClick = { manageOpen = false; onAction(if (act.lifecycle == "paused") "resume" else "pause", act.id, "pause", null) },
                                )
                                DropdownMenuItem(
                                    text = { Text("Mark concluded") },
                                    onClick = { manageOpen = false; onAction("conclude", act.id, "conclude", "Marked concluded") },
                                )
                                DropdownMenuItem(
                                    text = { Text("Archive") },
                                    onClick = { manageOpen = false; onAction("archive", act.id, "archive", "Archived") },
                                )
                            }
                        }
                    }
                }
            }
        }
        if (busy) item { LinearProgressIndicator(Modifier.fillMaxWidth()) }
        notice?.let { item { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary) } }
        error?.let { item { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error) } }
        val d = detail ?: return@LazyColumn
        val a = d.activity
        val quickActionDefs = a.quickActionDefs.ifEmpty {
            a.quickActions.ifEmpty { a.suggestedQuickActions }.map { QuickActionDefDto(id = it.lowercase(), label = it) }
        }

        item {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                d.parent?.let { p ->
                    TextButton({ onOpenChild(p.id) }, contentPadding = PaddingValues(0.dp)) {
                        Text("Part of ${p.name}", fontSize = 12.sp)
                    }
                }
                Text(
                    (if (!a.icon.isNullOrBlank()) "${a.icon} " else "") + a.name,
                    style = MaterialTheme.typography.headlineLarge,
                    color = surfacePrimaryInk(),
                )
                a.todayActionSummary?.let { summary ->
                    Text(summary, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.primary)
                }
            }
        }

        // 1-Tap Instant Quick Actions (Zero LLM) + Saved External Shortcuts
        item {
            GlassCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("One-tap actions", style = MaterialTheme.typography.titleMedium, color = surfacePrimaryInk())
                        TextButton({ editingActions = !editingActions }) {
                            Text(if (editingActions) "Done" else "Customize", fontSize = 12.sp)
                        }
                    }
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        a.shortcuts.forEach { sc ->
                            OutlinedButton(
                                onClick = {
                                    runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, sc.url.toUri())) }
                                },
                            ) { Text("${sc.label} ↗", fontSize = 12.sp) }
                        }
                        quickActionDefs.forEach { def ->
                            Surface(
                                shape = RoundedCornerShape(999.dp),
                                color = MaterialTheme.colorScheme.primaryContainer,
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    TextButton(
                                        onClick = {
                                            if (def.requestOptionalNote) {
                                                pendingNoteAction = def
                                                optionalNote = ""
                                            } else {
                                                onQuickTap(a.id, def, "")
                                            }
                                        },
                                        enabled = !busy,
                                    ) {
                                        Text(def.label, fontSize = 12.sp, color = MaterialTheme.colorScheme.onPrimaryContainer)
                                    }
                                    if (editingActions) {
                                        IconButton(
                                            onClick = {
                                                val next = quickActionDefs.filterNot { it.label == def.label }.map { it.label }
                                                onAction("quick_actions", a.id, hubJson.encodeToString(next), "Updated quick actions")
                                            },
                                            modifier = Modifier.size(28.dp),
                                        ) {
                                            Icon(Icons.Default.Close, "Remove ${def.label}", Modifier.size(13.dp))
                                        }
                                    }
                                }
                            }
                        }
                    }
                    if (editingActions) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = customAction,
                                onValueChange = { customAction = it },
                                placeholder = { Text("Add action (e.g. Portfolio checked)…", fontSize = 12.sp) },
                                singleLine = true,
                                modifier = Modifier.weight(1f),
                                colors = GlassFieldColors(),
                            )
                            Button(
                                enabled = customAction.isNotBlank() && !busy,
                                onClick = {
                                    val next = (quickActionDefs.map { it.label } + customAction.trim()).distinct()
                                    customAction = ""
                                    onAction("quick_actions", a.id, hubJson.encodeToString(next), "Added quick action")
                                },
                            ) { Text("Add", fontSize = 12.sp) }
                        }
                    }
                }
            }
        }

        // Resume Context
        d.resumeContext?.let { rc ->
            item {
                GlassCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Where you left off", style = MaterialTheme.typography.titleMedium, color = surfacePrimaryInk())
                        rc.lastDoing?.let { Text("Last doing: ${it.summary}", style = MaterialTheme.typography.bodyMedium, color = surfacePrimaryInk()) }
                        rc.lastAccomplished?.let { Text("Last progress: ${it.summary}", style = MaterialTheme.typography.bodyMedium, color = surfaceSecondaryInk()) }
                        Text(
                            "Next step: ${if (rc.plannedNext.status == "specified") rc.plannedNext.summary.orEmpty() else rc.plannedNext.note}",
                            style = MaterialTheme.typography.bodyMedium,
                            color = surfaceSecondaryInk(),
                        )
                        if (rc.notWorking.isNotEmpty()) {
                            Text("Unresolved: ${rc.notWorking.joinToString(" · ") { it.summary }}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
                        }
                        rc.suggestions.forEach { s ->
                            Text("Suggestion: ${s.text}", style = MaterialTheme.typography.bodySmall, color = surfaceMutedInk())
                        }
                    }
                }
            }
        }

        // Adaptive Visual Progress (Part 10: confirmed capabilities, daily/weekly/monthly comparisons, zero fake %)
        d.progressProfile?.let { prof ->
            val hasAnyProgress = prof.journeyNodes.isNotEmpty() ||
                prof.actionBreakdown.isNotEmpty() ||
                prof.practiceDays.isNotEmpty() ||
                prof.totals.milestones > 0 ||
                prof.totals.progressEvents > 0 ||
                prof.totals.outcomes > 0 ||
                prof.totals.decisions > 0 ||
                prof.totals.effortSessions > 0 ||
                prof.periods.month.interactions > 0
            if (hasAnyProgress) {
                item {
                    var selectedPeriod by remember { mutableStateOf("week") }
                    val bucket = when (selectedPeriod) {
                        "today" -> prof.periods.today
                        "month" -> prof.periods.month
                        else -> prof.periods.week
                    }
                    val title = when (prof.visualStyle) {
                        "capability_journey" -> "Confirmed capabilities"
                        "funnel_activity" -> "Activity & outcomes"
                        "learning_log" -> "Learning & practice"
                        else -> "Progress over time"
                    }
                    GlassCard(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Row(
                                Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(title, style = MaterialTheme.typography.titleMedium, color = surfacePrimaryInk())
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                listOf("today" to "Today", "week" to "7 days", "month" to "30 days").forEach { (key, label) ->
                                    FilterChip(
                                        selected = selectedPeriod == key,
                                        onClick = { selectedPeriod = key },
                                        label = { Text(label, fontSize = 11.sp) },
                                        colors = GlassChipColors(),
                                        border = glassChipBorder(selectedPeriod == key),
                                    )
                                }
                            }
                            val counts = listOf(
                                "Milestones" to bucket.milestones,
                                "Progress" to bucket.progress,
                                "Outcomes" to bucket.outcomes,
                                "Decisions" to bucket.decisions,
                                "Effort" to bucket.effort,
                                "Interactions" to bucket.interactions,
                            ).filter { it.second > 0 }
                            if (counts.isNotEmpty()) {
                                Row(
                                    Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    counts.forEach { (label, value) ->
                                        Surface(
                                            shape = RoundedCornerShape(10.dp),
                                            color = MaterialTheme.colorScheme.secondaryContainer,
                                        ) {
                                            Text(
                                                "$value $label",
                                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.onSecondaryContainer,
                                            )
                                        }
                                    }
                                }
                            } else {
                                Text(
                                    "No updates in this window — missing days are never penalized.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = surfaceMutedInk(),
                                )
                            }

                            if (prof.journeyNodes.isNotEmpty()) {
                                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    prof.journeyNodes.forEach { node ->
                                        val marker = when (node.state) {
                                            "confirmed" -> "✓"
                                            "investigating" -> "○"
                                            else -> "◆"
                                        }
                                        Row(
                                            Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.Top,
                                        ) {
                                            Text(
                                                "$marker  ${node.label}",
                                                style = MaterialTheme.typography.bodyMedium,
                                                color = if (node.state == "confirmed") surfacePrimaryInk() else surfaceSecondaryInk(),
                                                modifier = Modifier.weight(1f),
                                            )
                                            Spacer(Modifier.width(8.dp))
                                            Text(
                                                node.at.take(10),
                                                style = MaterialTheme.typography.labelSmall,
                                                color = surfaceMutedInk(),
                                            )
                                        }
                                    }
                                }
                            }

                            if (prof.actionBreakdown.isNotEmpty()) {
                                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Row(Modifier.fillMaxWidth()) {
                                        Text("Action", style = MaterialTheme.typography.labelSmall, color = surfaceMutedInk(), modifier = Modifier.weight(1f))
                                        Text("Today · 7d · 30d", style = MaterialTheme.typography.labelSmall, color = surfaceMutedInk())
                                    }
                                    prof.actionBreakdown.forEach { row ->
                                        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                            Text(row.label, style = MaterialTheme.typography.bodySmall, color = surfacePrimaryInk(), modifier = Modifier.weight(1f))
                                            Text(
                                                "${row.today} · ${row.week} · ${row.month}",
                                                style = MaterialTheme.typography.labelMedium,
                                                color = surfaceSecondaryInk(),
                                            )
                                        }
                                    }
                                }
                            }

                            if (prof.visualStyle == "learning_log" && prof.practiceDays.isNotEmpty()) {
                                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                                Text(
                                    "Practice days recorded: ${prof.practiceDays.size} (${prof.practiceDays.takeLast(5).joinToString(", ")})",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = surfaceSecondaryInk(),
                                )
                            }
                        }
                    }
                }
            }
        }

        if (d.children.isNotEmpty()) {
            item { Text("Sub-activities", style = MaterialTheme.typography.titleMedium, color = surfacePrimaryInk()) }
            items(d.children, key = { it.id }) { c ->
                GlassCard(Modifier.fillMaxWidth(), onClick = { onOpenChild(c.id) }) {
                    Column(Modifier.padding(14.dp)) {
                        Text(c.name, style = MaterialTheme.typography.titleSmall, color = surfacePrimaryInk())
                        Text(c.currentState.ifBlank { c.lifecycle }, style = MaterialTheme.typography.bodySmall, color = surfaceSecondaryInk())
                    }
                }
            }
        }

        item { Text("History & source evidence", style = MaterialTheme.typography.titleMedium, color = surfacePrimaryInk()) }
        items(a.history.reversed(), key = { it.observationId }) { h ->
            GlassCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(h.occurredAt.take(10), style = MaterialTheme.typography.labelSmall, color = surfaceMutedInk())
                        Text(h.role.uppercase(), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                    }
                    Text(h.source.quote, style = MaterialTheme.typography.bodyMedium, color = surfacePrimaryInk())
                }
            }
        }
    }
}
