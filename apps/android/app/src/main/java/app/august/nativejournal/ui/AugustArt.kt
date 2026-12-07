package app.august.nativejournal.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

internal fun DrawScope.drawSparkle(center: Offset, radius: Float, color: Color) {
    drawPath(Path().apply {
        moveTo(center.x, center.y - radius)
        quadraticTo(center.x + radius * .18f, center.y - radius * .18f, center.x + radius, center.y)
        quadraticTo(center.x + radius * .18f, center.y + radius * .18f, center.x, center.y + radius)
        quadraticTo(center.x - radius * .18f, center.y + radius * .18f, center.x - radius, center.y)
        quadraticTo(center.x - radius * .18f, center.y - radius * .18f, center.x, center.y - radius)
        close()
    }, color)
}

@Composable
internal fun ReviewCover(period: String, count: Int?) {
    val blue = LocalAugustBlueSurface.current
    val dark = LocalAugustDark.current
    val primary = surfacePrimaryInk()
    val secondary = surfaceSecondaryInk()
    val accent = surfaceAccentInk()
    GlassCard(Modifier.fillMaxWidth(), shape = RoundedCornerShape(28.dp)) {
        Column(Modifier.fillMaxWidth().padding(22.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(
                "A LITTLE PERSPECTIVE",
                style = MaterialTheme.typography.labelSmall.copy(letterSpacing = 1.4.sp),
                color = accent,
            )
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    "Look how far\nyou've come.",
                    Modifier.weight(1f),
                    style = MaterialTheme.typography.headlineLarge.copy(fontWeight = FontWeight.Light),
                    color = primary,
                )
                Box(
                    Modifier
                        .size(64.dp)
                        .clip(CircleShape)
                        .background(
                            if (blue) Brush.radialGradient(listOf(Color.White.copy(alpha = 0.28f), Color.White.copy(alpha = 0.12f)))
                            else if (dark) Brush.radialGradient(listOf(Color(0xFF28365C), Color(0xFF1A223B)))
                            else Brush.radialGradient(listOf(StudioBlueSoft, Color(0xFFDCEAFF))),
                            CircleShape,
                        )
                        .border(BorderStroke(1.dp, if (blue) Color.White.copy(alpha = 0.50f) else surfaceDividerColor()), CircleShape),
                    contentAlignment = Alignment.Center,
                ) {
                    AugustCrestMark(Modifier.size(26.dp), tint = if (blue) Color.White else accent)
                }
            }
            Text(
                when (period) { "7" -> "The last seven days"; "30" -> "The last thirty days"; else -> "Your story, so far" },
                style = MaterialTheme.typography.bodyMedium,
                color = secondary,
            )
            count?.let {
                Text(
                    "$it saved ${if (it == 1) "moment" else "moments"}",
                    style = MaterialTheme.typography.labelLarge,
                    color = primary,
                )
            }
        }
    }
}

@Composable
internal fun CompletionCard(title: String) {
    val blue = LocalAugustBlueSurface.current
    val primary = surfacePrimaryInk()
    val secondary = surfaceSecondaryInk()
    val badgeBg = if (blue) Color.White.copy(alpha = 0.22f) else StudioBlueSoft
    val checkTint = if (blue) Color.White else StudioBlueAccent
    GlassCard(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(24.dp),
        tintColor = if (blue) MaterialTheme.colorScheme.tertiary else null,
    ) {
        Row(
            Modifier.fillMaxWidth().padding(20.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Canvas(Modifier.size(48.dp)) {
                drawCircle(badgeBg)
                drawPath(
                    Path().apply {
                        moveTo(size.width * .25f, size.height * .5f)
                        lineTo(size.width * .44f, size.height * .67f)
                        lineTo(size.width * .76f, size.height * .32f)
                    },
                    checkTint,
                    style = Stroke(3.dp.toPx()),
                )
                drawSparkle(Offset(size.width * .9f, size.height * .1f), 6.dp.toPx(), checkTint)
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("A little more done.", style = MaterialTheme.typography.titleLarge, color = primary)
                Text(title, style = MaterialTheme.typography.bodyMedium, color = secondary, maxLines = 2)
            }
        }
    }
}
