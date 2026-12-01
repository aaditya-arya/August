package app.august.nativejournal.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp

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

/** Vector artwork stays crisp at every screen size and follows August's palette. */
@Composable
internal fun JournalIllustration(modifier: Modifier = Modifier) {
    val palette = MaterialTheme.colorScheme
    Canvas(modifier) {
        val unit = size.minDimension / 160f
        val origin = Offset(size.width / 2, size.height / 2)
        fun p(x: Float, y: Float) = origin + Offset(x * unit, y * unit)
        drawCircle(palette.primary.copy(alpha = .08f), 67 * unit, origin)
        rotate(-12f, origin) {
            drawRoundRect(palette.primary.copy(alpha = .16f), p(-48f, -48f), Size(96 * unit, 110 * unit), androidx.compose.ui.geometry.CornerRadius(13 * unit))
            drawRoundRect(palette.primary, p(-43f, -54f), Size(89 * unit, 109 * unit), androidx.compose.ui.geometry.CornerRadius(12 * unit))
            drawRoundRect(palette.surfaceContainerLow, p(-32f, -46f), Size(70 * unit, 92 * unit), androidx.compose.ui.geometry.CornerRadius(6 * unit))
            drawLine(palette.primary.copy(alpha = .45f), p(-18f, -26f), p(20f, -26f), 2 * unit)
            drawLine(palette.outline, p(-18f, -13f), p(25f, -13f), 2 * unit)
            drawLine(palette.outline, p(-18f, 0f), p(16f, 0f), 2 * unit)
            drawLine(palette.outline, p(-18f, 13f), p(23f, 13f), 2 * unit)
            drawPath(Path().apply { moveTo(p(15f, -46f).x, p(15f, -46f).y); lineTo(p(26f, -46f).x, p(26f, -46f).y); lineTo(p(26f, -21f).x, p(26f, -21f).y); lineTo(p(20.5f, -26f).x, p(20.5f, -26f).y); lineTo(p(15f, -21f).x, p(15f, -21f).y); close() }, palette.primaryContainer)
        }
        drawSparkle(p(55f, -45f), 14 * unit, palette.primary)
        drawSparkle(p(-61f, 22f), 8 * unit, palette.tertiary)
        drawCircle(palette.secondary, 3 * unit, p(52f, 42f))
        drawCircle(palette.primary.copy(alpha = .35f), 2 * unit, p(-44f, -58f))
    }
}

@Composable
internal fun ReviewCover(period: String, count: Int?) {
    val palette = MaterialTheme.colorScheme
    Surface(shape = RoundedCornerShape(28.dp), color = palette.primaryContainer) {
        Column(Modifier.fillMaxWidth().background(Brush.linearGradient(listOf(palette.primaryContainer, palette.surfaceContainerLow))).padding(24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("A LITTLE PERSPECTIVE", style = MaterialTheme.typography.labelSmall, color = palette.primary)
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Look how far\nyou've come.", Modifier.weight(1f), style = MaterialTheme.typography.headlineLarge.copy(fontFamily = FontFamily.Serif), color = palette.onSurface)
                JournalIllustration(Modifier.size(92.dp))
            }
            Text(when (period) { "7" -> "The last seven days"; "30" -> "The last thirty days"; else -> "Your story, so far" }, style = MaterialTheme.typography.bodyMedium, color = palette.onSurfaceVariant)
            count?.let { Text("$it saved ${if (it == 1) "moment" else "moments"}", style = MaterialTheme.typography.labelLarge, color = palette.primary) }
        }
    }
}

@Composable
internal fun CompletionCard(title: String) {
    val palette = MaterialTheme.colorScheme
    Surface(shape = RoundedCornerShape(26.dp), color = palette.tertiaryContainer) {
        Row(Modifier.fillMaxWidth().padding(22.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            Canvas(Modifier.size(52.dp)) {
                drawCircle(palette.tertiary.copy(alpha = .12f))
                drawPath(Path().apply { moveTo(size.width * .25f, size.height * .5f); lineTo(size.width * .44f, size.height * .67f); lineTo(size.width * .76f, size.height * .32f) }, palette.tertiary, style = Stroke(3.dp.toPx()))
                drawSparkle(Offset(size.width * .9f, size.height * .1f), 6.dp.toPx(), palette.tertiary)
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("A little more done.", style = MaterialTheme.typography.titleLarge, color = palette.onTertiaryContainer)
                Text(title, style = MaterialTheme.typography.bodyMedium, color = palette.onTertiaryContainer, maxLines = 2)
            }
        }
    }
}
