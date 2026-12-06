package app.august.nativejournal.ui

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
    DateTimeFormatter.ofPattern(pattern, Locale.getDefault()).withZone(ZoneId.systemDefault()).format(Instant.parse(value))
}.getOrElse { "Date unavailable" }

fun momentDay(value: String): String = runCatching {
    val day = Instant.parse(value).atZone(ZoneId.systemDefault()).toLocalDate()
    when (day) {
        LocalDate.now() -> "Today"
        LocalDate.now().minusDays(1) -> "Yesterday"
        else -> day.format(DateTimeFormatter.ofPattern("EEEE, MMM d", Locale.getDefault()))
    }
}.getOrElse { "Other moments" }

@Composable
fun PageHeading(eyebrow: String, title: String, description: String? = null) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(eyebrow.uppercase(), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.secondary)
        Text(title, style = MaterialTheme.typography.headlineLarge, fontWeight = FontWeight.Light, color = Color.White)
        description?.let { Text(it, style = MaterialTheme.typography.bodyLarge, color = Color.White.copy(alpha = 0.82f)) }
    }
}

@Composable
fun EmptyState(title: String, description: String, action: String? = null, onAction: () -> Unit = {}) {
    GlassCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(title, style = MaterialTheme.typography.titleLarge, color = Color.White)
            Text(description, color = Color.White.copy(alpha = 0.82f))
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
    GlassCard(
        modifier = Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
        tintColor = Color(0xFF7B2B45),
    ) {
        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Default.Info, null, tint = Color.White)
                Text(title, style = MaterialTheme.typography.titleMedium, color = Color.White)
            }
            Text(message, color = Color.White.copy(alpha = 0.88f), style = MaterialTheme.typography.bodyMedium)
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
    GlassCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(title, style = MaterialTheme.typography.titleMedium, color = Color.White)
            Text(description, style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.80f))
            LinearProgressIndicator(
                Modifier.fillMaxWidth(),
                color = Color.White,
                trackColor = Color.White.copy(alpha = 0.22f),
            )
        }
    }
}

@Composable
fun MomentCard(moment: Moment, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val accent = when (moment.category) {
        "Quiet_Moment", "Milestone_HardWork" -> MaterialTheme.colorScheme.secondary
        "Wishlist", "Media_Log" -> MaterialTheme.colorScheme.tertiary
        "Hard_Truth" -> MaterialTheme.colorScheme.error
        else -> Color.White
    }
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
                    color = accent.copy(alpha = 0.20f),
                    border = BorderStroke(1.dp, accent.copy(alpha = 0.42f)),
                ) {
                    Text(
                        categoryLabel(moment.category),
                        Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                        style = MaterialTheme.typography.labelMedium,
                        color = Color.White,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                Text(momentDate(moment.eventTimestamp, "h:mm a"), style = MaterialTheme.typography.labelSmall, color = Color.White.copy(alpha = 0.74f))
            }
            moment.memory?.title?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.titleMedium, color = Color.White) }
            Text(
                moment.content,
                style = MaterialTheme.typography.bodyMedium,
                maxLines = 3,
                overflow = TextOverflow.Ellipsis,
                color = Color.White.copy(alpha = 0.86f),
            )
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                LazyRow(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(moment.tags.take(3)) { tag -> Text("#$tag", style = MaterialTheme.typography.labelSmall, color = accent.copy(alpha = 0.92f)) }
                }
                Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = null, tint = Color.White.copy(alpha = 0.75f))
            }
        }
    }
}

@Composable
fun MomentDetail(moment: Moment, share: () -> Unit) {
    Column(
        Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 24.dp).padding(bottom = 36.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp),
    ) {
        Text(categoryLabel(moment.category), color = MaterialTheme.colorScheme.secondary, style = MaterialTheme.typography.labelLarge)
        Text(moment.memory?.title?.ifBlank { null } ?: "A moment worth keeping", style = MaterialTheme.typography.headlineSmall, color = Color.White)
        Text(momentDate(moment.eventTimestamp), color = Color.White.copy(alpha = 0.76f), style = MaterialTheme.typography.labelMedium)
        SelectionContainer { Text(moment.content, style = MaterialTheme.typography.bodyLarge, color = Color.White) }
        if (moment.tags.isNotEmpty()) Text(moment.tags.joinToString("  ") { "#$it" }, color = Color.White.copy(alpha = 0.78f))
        OutlinedButton(
            onClick = share,
            shape = RoundedCornerShape(999.dp),
            border = BorderStroke(1.dp, Color.White.copy(alpha = 0.42f)),
            colors = ButtonDefaults.outlinedButtonColors(contentColor = Color.White),
        ) {
            Icon(Icons.Default.Share, null, Modifier.size(18.dp)); Spacer(Modifier.width(8.dp)); Text("Share this moment")
        }
    }
}
