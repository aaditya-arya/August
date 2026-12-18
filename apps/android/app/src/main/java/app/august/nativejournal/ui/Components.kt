package app.august.nativejournal.ui

import app.august.nativejournal.data.parseJournalInstant

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.august.nativejournal.data.Moment
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

fun categoryLabel(category: String) = when (category) {
    "Milestone_HardWork" -> "Milestone"
    "Perspective_Lesson" -> "Perspective"
    "Quiet_Moment" -> "Quiet moment"
    "Hard_Truth" -> "Hard truth"
    "Media_Log" -> "Media log"
    "Daily_Log" -> "Daily life"
    "Shaairi_Quote" -> "Words to keep"
    else -> category.replace('_', ' ')
}

fun momentDate(value: String, pattern: String = "MMM d · h:mm a"): String = runCatching {
    DateTimeFormatter.ofPattern(pattern, Locale.getDefault()).withZone(ZoneId.systemDefault()).format(parseJournalInstant(value))
}.getOrElse { "Date unavailable" }

fun momentDay(value: String): String = runCatching {
    val day = parseJournalInstant(value).atZone(ZoneId.systemDefault()).toLocalDate()
    when (day) {
        LocalDate.now() -> "Today"
        LocalDate.now().minusDays(1) -> "Yesterday"
        else -> day.format(DateTimeFormatter.ofPattern("EEEE, MMM d", Locale.getDefault()))
    }
}.getOrElse { "Other moments" }

@Composable
fun PageHeading(eyebrow: String, title: String, description: String? = null) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(eyebrow.uppercase(), style = MaterialTheme.typography.labelMedium, color = surfaceAccentInk())
        Text(title, style = MaterialTheme.typography.headlineLarge, fontWeight = FontWeight.Light, color = surfacePrimaryInk())
        description?.let { Text(it, style = MaterialTheme.typography.bodyLarge, color = surfaceSecondaryInk()) }
    }
}

@Composable
fun EmptyState(title: String, description: String, action: String? = null, onAction: () -> Unit = {}) {
    val primary = surfacePrimaryInk()
    val secondary = surfaceSecondaryInk()
    GlassCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(title, style = MaterialTheme.typography.titleLarge, color = primary)
            Text(description, color = secondary)
            if (action != null) {
                FilledTonalButton(
                    onClick = onAction,
                    shape = RoundedCornerShape(999.dp),
                    colors = glassTonalButtonColors(),
                ) { Text(action) }
            }
        }
    }
}

@Composable
fun RequestError(title: String, message: String, retry: () -> Unit) {
    val primary = surfacePrimaryInk()
    val secondary = surfaceSecondaryInk()
    val tint = if (LocalAugustBlueSurface.current) Color(0xFF7B2B45) else MaterialTheme.colorScheme.errorContainer
    val titleColor = if (LocalAugustBlueSurface.current) Color.White else MaterialTheme.colorScheme.error
    GlassCard(
        modifier = Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
        tintColor = tint,
    ) {
        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Default.Info, null, tint = titleColor)
                Text(title, style = MaterialTheme.typography.titleMedium, color = titleColor)
            }
            Text(message, color = if (LocalAugustBlueSurface.current) primary.copy(alpha = 0.90f) else secondary, style = MaterialTheme.typography.bodyMedium)
            FilledTonalButton(
                onClick = retry,
                shape = RoundedCornerShape(999.dp),
                colors = glassTonalButtonColors(),
            ) {
                Icon(Icons.Default.Refresh, null, Modifier.size(18.dp)); Spacer(Modifier.width(8.dp)); Text("Try again")
            }
        }
    }
}

@Composable
fun LoadingCard(title: String, description: String) {
    val primary = surfacePrimaryInk()
    val secondary = surfaceSecondaryInk()
    GlassCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(title, style = MaterialTheme.typography.titleMedium, color = primary)
            Text(description, style = MaterialTheme.typography.bodyMedium, color = secondary)
            LinearProgressIndicator(
                Modifier.fillMaxWidth(),
                color = surfaceAccentInk(),
                trackColor = surfaceTrackColor(),
            )
        }
    }
}

@Composable
fun MomentCard(moment: Moment, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val blue = LocalAugustBlueSurface.current
    val dark = LocalAugustDark.current
    val primary = surfacePrimaryInk()
    val secondary = surfaceSecondaryInk()
    val accent = when (moment.category) {
        "Quiet_Moment", "Milestone_HardWork" -> if (blue) Color(0xFF9CD5FF) else Color(0xFF1E7E68)
        "Wishlist", "Media_Log" -> if (blue) Color(0xFFD6E8FF) else StudioBlueAccent
        "Hard_Truth" -> if (blue) Color(0xFFFFB4C4) else StudioErrorInk
        else -> if (blue) Color.White else MaterialTheme.colorScheme.primary
    }
    val pillBg = if (blue) accent.copy(alpha = 0.20f) else if (dark) accent.copy(alpha = 0.16f) else Color(0xFFF1F3F8)
    val pillBorder = if (blue) accent.copy(alpha = 0.42f) else surfaceDividerColor()
    GlassCard(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(22.dp),
        onClick = onClick,
    ) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Surface(
                    modifier = Modifier.weight(1f, fill = false),
                    shape = RoundedCornerShape(999.dp),
                    color = pillBg,
                    border = BorderStroke(1.dp, pillBorder),
                ) {
                    Text(
                        categoryLabel(moment.category),
                        Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                        style = MaterialTheme.typography.labelMedium,
                        color = if (blue) Color.White else accent,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                Text(momentDate(moment.eventTimestamp, "h:mm a"), style = MaterialTheme.typography.labelSmall, color = secondary)
            }
            moment.memory?.title?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.titleMedium, color = primary) }
            Text(
                moment.content,
                style = MaterialTheme.typography.bodyMedium,
                maxLines = 3,
                overflow = TextOverflow.Ellipsis,
                color = secondary,
            )
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                LazyRow(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(moment.tags.take(3)) { tag -> Text("#$tag", style = MaterialTheme.typography.labelSmall, color = accent.copy(alpha = 0.92f)) }
                }
                Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = null, tint = secondary)
            }
        }
    }
}

@Composable
fun MomentDetail(moment: Moment, share: () -> Unit) {
    val primary = surfacePrimaryInk()
    val secondary = surfaceSecondaryInk()
    Column(
        Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 24.dp).padding(bottom = 36.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp),
    ) {
        Text(categoryLabel(moment.category), color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelLarge)
        Text(moment.memory?.title?.ifBlank { null } ?: "A moment worth keeping", style = MaterialTheme.typography.headlineSmall, color = primary)
        Text(momentDate(moment.eventTimestamp), color = secondary, style = MaterialTheme.typography.labelMedium)
        SelectionContainer { Text(moment.content, style = MaterialTheme.typography.bodyLarge, color = primary) }
        if (moment.tags.isNotEmpty()) Text(moment.tags.joinToString("  ") { "#$it" }, color = secondary)
        OutlinedButton(
            onClick = share,
            shape = RoundedCornerShape(999.dp),
            border = BorderStroke(1.dp, surfaceDividerColor()),
            colors = ButtonDefaults.outlinedButtonColors(contentColor = primary),
        ) {
            Icon(Icons.Default.Share, null, Modifier.size(18.dp)); Spacer(Modifier.width(8.dp)); Text("Share this moment")
        }
    }
}
