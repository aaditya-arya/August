package app.august.nativejournal.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.august.nativejournal.data.Moment
import kotlinx.coroutines.*
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

@Serializable private data class Entry(val id: String, val name: String, val quote: String, val intent: String, val at: String, val owner: String, val options: List<String>, val note: String = "")
@Serializable private data class Subject(val id: String, val name: String, val status: String, val history: List<Entry>)
@Serializable private data class CollectionView(val id: String, val path: List<String>, val items: List<String>)
@Serializable private data class Job(val state: String)
@Serializable private data class ConnectionView(val id: String, val from: String, val to: String, val confirmed: Boolean)
@Serializable private data class World(val sample: Boolean = false, val links: List<ConnectionView> = emptyList(), val groups: List<CollectionView>, val pending: List<Entry>, val items: List<Subject>, val jobs: List<Job>, val undo: String? = null)
private val reader = Json { ignoreUnknownKeys = true }

@Composable
internal fun UniverseScreen(preview: Boolean, request: suspend (String, String, String) -> String) {
    val scope = rememberCoroutineScope()
    var data by remember { mutableStateOf<World?>(null) }
    var error by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var search by remember { mutableStateOf("") }
    var open by remember { mutableStateOf("") }
    var prompt by remember { mutableStateOf<Pair<String, String>?>(null) }
    fun send(action: String = "", target: String = "", value: String = "") {
        if (busy || preview) return
        busy = true
        scope.launch {
            try {
                data = reader.decodeFromString<World>(request(action, target, value))
                error = false
            } catch (e: CancellationException) { throw e }
            catch (_: Exception) { error = true }
            finally { busy = false }
        }
    }
    LaunchedEffect(Unit) { send() }
    LaunchedEffect(data, busy, error) {
        if (!busy && !error && data?.jobs?.any { it.state != "failed" } == true) {
            delay(15000)
            send()
        }
    }
    prompt?.let { (action, target) ->
        var value by remember { mutableStateOf("") }
        AlertDialog(onDismissRequest = { prompt = null }, title = { Text(action.replaceFirstChar { it.uppercase() }) },
            text = { OutlinedTextField(value, { value = it }, label = { Text(if (action in listOf("move", "relocate", "merge", "split")) "Area/Collection" else "New value") }) },
            confirmButton = { TextButton({ send(action, target, value); prompt = null }, enabled = value.isNotBlank()) { Text("Save") } },
            dismissButton = { TextButton({ prompt = null }) { Text("Cancel") } })
    }
    LazyColumn(contentPadding = PaddingValues(20.dp, 8.dp, 20.dp, 112.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item { Text("Your universe", style = MaterialTheme.typography.headlineLarge, color = surfacePrimaryInk()) }
        if (preview) item { Text("Sign in to discover collections from your journal.", color = surfacePrimaryInk()) }
        if (busy) item { LinearProgressIndicator(Modifier.fillMaxWidth()) }
        if (error) item { TextButton({ send() }) { Text("Couldn't load your universe. Retry") } }
        val world = data ?: return@LazyColumn
        if (world.sample) item { Text("Read-only sample. Personal collections are waiting for server setup.", color = surfaceSecondaryInk()) }
        item {
            OutlinedTextField(search, { search = it }, Modifier.fillMaxWidth(), label = { Text("Find a subject or collection") })
            Row {
                TextButton({ send() }) { Text("Refresh") }
                world.undo?.let { TextButton({ send("undo", it) }) { Text("Undo") } }
                if (world.jobs.any { it.state == "failed" }) TextButton({ send("retry") }) { Text("Retry failed") }
            }
            if (world.jobs.isNotEmpty()) Text("Organizing · ${world.jobs.size} remaining", color = surfaceSecondaryInk())
        }
        items(world.pending) { fact ->
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp)) {
                    Text("What did you mean by ${fact.name}?", style = MaterialTheme.typography.titleMedium)
                    Text(fact.quote)
                    fact.options.forEach { TextButton({ send("answer", fact.id, it) }) { Text(it.replace("|", " · ")) } }
                    TextButton({ prompt = "answer" to fact.id }) { Text("Something else") }
                    Row {
                        TextButton({ send("answer", fact.id, "later") }) { Text("Decide later") }
                        TextButton({ send("answer", fact.id, "ignore") }) { Text("Ignore") }
                    }
                }
            }
        }
        val index = world.items.associateBy { it.id }
        items(world.groups, key = { it.id }) { group ->
            val title = group.path.joinToString(" / ")
            val subjects = group.items.mapNotNull { index[it] }.filter { it.name.contains(search, true) || title.contains(search, true) }
            if (subjects.isNotEmpty()) Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface.copy(alpha = .78f), contentColor = surfacePrimaryInk())) {
                Column(Modifier.fillMaxWidth().padding(16.dp)) {
                    Text(title, style = MaterialTheme.typography.titleLarge)
                    if (!world.sample) Row {
                        TextButton({ prompt = "rename" to group.id }) { Text("Rename") }
                        TextButton({ prompt = "relocate" to group.id }) { Text("Move") }
                        if (world.groups.size > 1) TextButton({ prompt = "merge" to group.id }) { Text("Merge") }
                    }
                    subjects.forEach { item ->
                        HorizontalDivider()
                        TextButton({ open = if (open == item.id) "" else item.id }) { Text(listOf(item.name, item.status).filter { it.isNotBlank() }.joinToString(" · ")) }
                        if (open == item.id) {
                            item.history.forEach {
                                Text(momentDay(it.at) + " · " + it.owner + " · " + it.intent, style = MaterialTheme.typography.labelMedium)
                                Text(it.quote, Modifier.padding(vertical = 8.dp))
                            }
                            if (!world.sample) Row {
                                TextButton({ prompt = "split" to item.id }) { Text("Split into new collection") }
                                TextButton({ send("hide", item.id, "yes") }) { Text("Dismiss") }
                            }
                            if (!world.sample) Row {
                                TextButton({ prompt = "status" to item.id }) { Text("Status") }
                                TextButton({ prompt = "move" to item.id }) { Text("Move") }
                                TextButton({ prompt = "identify" to item.id }) { Text("Correct") }
                            }
                        }
                    }
                }
            }
        }
        items(world.links) { link ->
            Text(link.from + " \u2194 " + link.to, color = surfacePrimaryInk())
            Row {
                if (!link.confirmed) TextButton({ send("link", link.id, "confirm") }) { Text("Confirm") }
                TextButton({ send("link", link.id, "reject") }) { Text("Dismiss") }
            }
        }
        if (!world.sample) item { OutlinedButton({ send("history", "", "all") }, enabled = !busy) { Text("Organize all previous entries with AI") } }
    }
}

@Composable
internal fun WeekStories(moments: List<Moment>, stories: List<app.august.nativejournal.data.DayStory>, selected: (Moment) -> Unit) {
    if (moments.isEmpty()) return
    var tone by remember { mutableStateOf("Gentle") }
    if (stories.isNotEmpty()) Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        listOf("Gentle", "Playful", "Factual").forEach { option ->
            FilterChip(selected = tone == option, onClick = { tone = option }, label = { Text(option) })
        }
    }
    val days = moments.filter { moment ->
        val instant = runCatching { app.august.nativejournal.data.parseJournalInstant(moment.memory?.recordedAt ?: moment.createdAt) }.getOrNull()
        instant != null && !instant.isAfter(java.time.Instant.now()) && instant.isAfter(java.time.Instant.now().minusSeconds(604800))
    }.sortedBy { it.memory?.recordedAt ?: it.createdAt }.groupBy { momentDay(it.memory?.recordedAt ?: it.createdAt) }
    LazyRow(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        items(days.keys.toList()) { day ->
            Card(Modifier.width(282.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = .78f), contentColor = MaterialTheme.colorScheme.onPrimaryContainer)) {
                Column(Modifier.padding(18.dp)) {
                    Text(day, style = MaterialTheme.typography.headlineSmall)
                    stories.firstOrNull { story -> days.getValue(day).any { it.id == story.id && it.content.contains(story.quote) } }?.let {
                        Text(when (tone) {
                            "Playful" -> if (it.sensitive) it.gentle else it.playful
                            "Factual" -> it.factual
                            else -> it.gentle
                        }, Modifier.padding(vertical = 8.dp))
                    }
                    days.getValue(day).forEach { moment ->
                        TextButton({ selected(moment) }) { Text(moment.content, maxLines = 5) }
                    }
                }
            }
        }
    }
}
