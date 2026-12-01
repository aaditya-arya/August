package app.august.nativejournal.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.*
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.*
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import app.august.nativejournal.data.PassageKind
import app.august.nativejournal.data.writingPassages

@Composable
internal fun WritingEditor(text: String, revision: Long, enabled: Boolean, edit: (String) -> Unit) {
    val palette = MaterialTheme.colorScheme
    // IME state changes immediately; storage acknowledgements must not replay
    // older text over it. Only explicit draft replacements change revision.
    var value by remember(revision) { mutableStateOf(TextFieldValue(text, TextRange(text.length))) }
    var layout by remember { mutableStateOf<TextLayoutResult?>(null) }
    var burst by remember { mutableIntStateOf(0) }
    val shimmer = remember { Animatable(1f) }
    LaunchedEffect(burst) {
        if (burst > 0) { shimmer.snapTo(0f); shimmer.animateTo(1f, tween(600)) }
    }
    val highlight = remember(palette) { VisualTransformation { input ->
        val styled = buildAnnotatedString {
            append(input)
            writingPassages(input.text).forEach { passage ->
                val color = when (passage.kind) {
                    PassageKind.Task -> palette.secondaryContainer
                    PassageKind.Event -> palette.tertiaryContainer
                    PassageKind.Reflection -> palette.primaryContainer
                }
                addStyle(SpanStyle(background = color), passage.start, passage.end)
            }
        }
        TransformedText(styled, OffsetMapping.Identity)
    } }
    Surface(shape = RoundedCornerShape(26.dp), color = palette.surfaceContainerLow, border = BorderStroke(1.dp, palette.outlineVariant)) {
        Box(Modifier.fillMaxWidth().padding(22.dp)) {
            if (value.text.isEmpty()) Text("Start anywhere.\nWhat stayed with you today?", color = palette.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge.copy(fontFamily = FontFamily.Serif, fontSize = 21.sp, lineHeight = 34.sp))
            BasicTextField(
                value = value,
                onValueChange = { next ->
                    val changed = next.text != value.text
                    if (next.text.length > value.text.length) burst++
                    value = next
                    if (changed) edit(next.text)
                },
                enabled = enabled,
                modifier = Modifier.fillMaxWidth().heightIn(min = 300.dp).semantics { contentDescription = "Write your moment" },
                textStyle = MaterialTheme.typography.bodyLarge.copy(color = palette.onSurface, fontFamily = FontFamily.Serif, fontSize = 21.sp, lineHeight = 34.sp),
                cursorBrush = SolidColor(palette.primary),
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                visualTransformation = highlight,
                onTextLayout = { layout = it },
            )
            Canvas(Modifier.matchParentSize()) {
                val result = layout ?: return@Canvas
                if (shimmer.value >= 1f || !enabled || value.text.isEmpty()) return@Canvas
                val caret = result.getCursorRect(value.selection.end.coerceIn(0, result.layoutInput.text.length))
                val t = shimmer.value
                val colors = listOf(palette.primary, palette.secondary, palette.tertiary)
                repeat(3) { i ->
                    val x = caret.left + (i - 1) * (9 + t * 15).dp.toPx()
                    val y = caret.top - (7 + t * (19 + i * 7)).dp.toPx()
                    drawSparkle(Offset(x.coerceIn(5.dp.toPx(), size.width - 5.dp.toPx()), y.coerceAtLeast(5.dp.toPx())), (2.5f + i * .6f).dp.toPx() * (1 - t * .4f), colors[i].copy(alpha = (1 - t) * .75f))
                }
            }
        }
    }
}
