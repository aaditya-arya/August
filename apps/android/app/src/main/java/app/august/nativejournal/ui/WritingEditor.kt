package app.august.nativejournal.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.OffsetMapping
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.input.TransformedText
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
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
    val highlight = remember {
        VisualTransformation { input ->
            val styled = buildAnnotatedString {
                append(input)
                writingPassages(input.text).forEach { passage ->
                    val color = when (passage.kind) {
                        PassageKind.Task -> Color(0x52F6D2DA)
                        PassageKind.Event -> Color(0x4AD6DEFF)
                        PassageKind.Reflection -> Color(0x38FFFFFF)
                    }
                    addStyle(SpanStyle(background = color), passage.start, passage.end)
                }
            }
            TransformedText(styled, OffsetMapping.Identity)
        }
    }
    GlassCard(Modifier.fillMaxWidth(), shape = RoundedCornerShape(28.dp)) {
        Box(Modifier.fillMaxWidth().padding(22.dp)) {
            if (value.text.isEmpty()) Text(
                "Start anywhere.\nWhat stayed with you today?",
                color = Color.White.copy(alpha = 0.62f),
                style = MaterialTheme.typography.bodyLarge.copy(fontFamily = FontFamily.SansSerif, fontSize = 20.sp, lineHeight = 32.sp),
            )
            BasicTextField(
                value = value,
                onValueChange = { next ->
                    val changed = next.text != value.text
                    if (next.text.length > value.text.length) burst++
                    value = next
                    if (changed) edit(next.text)
                },
                enabled = enabled,
                modifier = Modifier.fillMaxWidth().heightIn(min = 290.dp).semantics { contentDescription = "Write your moment" },
                textStyle = MaterialTheme.typography.bodyLarge.copy(color = Color.White, fontFamily = FontFamily.SansSerif, fontSize = 20.sp, lineHeight = 32.sp),
                cursorBrush = SolidColor(Color.White),
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                visualTransformation = highlight,
                onTextLayout = { layout = it },
            )
            Canvas(Modifier.matchParentSize()) {
                val result = layout ?: return@Canvas
                if (shimmer.value >= 1f || !enabled || value.text.isEmpty()) return@Canvas
                val caret = result.getCursorRect(value.selection.end.coerceIn(0, result.layoutInput.text.length))
                val t = shimmer.value
                val colors = listOf(Color.White, palette.secondary, palette.tertiary)
                repeat(3) { i ->
                    val x = caret.left + (i - 1) * (9 + t * 15).dp.toPx()
                    val y = caret.top - (7 + t * (19 + i * 7)).dp.toPx()
                    drawSparkle(
                        Offset(x.coerceIn(5.dp.toPx(), size.width - 5.dp.toPx()), y.coerceAtLeast(5.dp.toPx())),
                        (2.5f + i * .6f).dp.toPx() * (1 - t * .4f),
                        colors[i].copy(alpha = (1 - t) * .85f),
                    )
                }
            }
        }
    }
}
