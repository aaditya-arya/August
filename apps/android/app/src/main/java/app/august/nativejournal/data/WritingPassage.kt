package app.august.nativejournal.data

enum class PassageKind { Task, Event, Reflection }
data class WritingPassage(val start: Int, val end: Int, val text: String, val kind: PassageKind)

private val sentences = Regex("""[^.!?\n]+(?:[.!?]+|\n|$)""")
private val cancelled = Regex("""\b(cancelled|canceled|skipped|skipping|someday|might buy|wish i had)\b""", RegexOption.IGNORE_CASE)
private val events = Regex("""\b(meeting|appointment|conference|dentist|doctor|interview|flight|dinner with)\b""", RegexOption.IGNORE_CASE)
private val work = Regex("""\b(remind me|need to|have to|must|working on|building|finish|submit|pay|call|deadline|due|want to (build|create|make|learn))\b""", RegexOption.IGNORE_CASE)
private val feelings = Regex("""\b(feel|felt|feeling|happy|sad|grateful|anxious|lonely|proud|overwhelmed|calm|peaceful|stressed|relieved|excited|hurt|loved|missed|quiet walk|heart|remember|learned)\b""", RegexOption.IGNORE_CASE)

/** Hints while writing; the server remains the authority for saved tasks. */
fun writingPassages(text: String): List<WritingPassage> = sentences.findAll(text).mapNotNull { match ->
    val value = match.value.trim()
    val kind = when {
        value.isEmpty() -> null
        !cancelled.containsMatchIn(value) && events.containsMatchIn(value) -> PassageKind.Event
        !cancelled.containsMatchIn(value) && work.containsMatchIn(value) -> PassageKind.Task
        feelings.containsMatchIn(value) -> PassageKind.Reflection
        else -> null
    } ?: return@mapNotNull null
    val start = match.range.first + match.value.indexOfFirst { !it.isWhitespace() }
    WritingPassage(start, start + value.length, value, kind)
}.toList()
