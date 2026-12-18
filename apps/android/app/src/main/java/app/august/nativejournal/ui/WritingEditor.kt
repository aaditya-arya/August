package app.august.nativejournal.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalDensity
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

@OptIn(ExperimentalFoundationApi::class)
@Composable
internal fun WritingEditor(text: String, revision: Long, enabled: Boolean, edit: (String) -> Unit) {
    // IME state changes immediately; storage acknowledgements must not replay
    // older text over it. Only explicit draft replacements change revision.
    var value by remember(revision) { mutableStateOf(TextFieldValue(text, TextRange(text.length))) }
    var layout by remember { mutableStateOf<TextLayoutResult?>(null) }
    var burst by remember { mutableIntStateOf(0) }
    var focused by remember { mutableStateOf(false) }
    val dark = LocalAugustDark.current
    val density = LocalDensity.current
    val ink = surfacePrimaryInk()
    val secondaryInk = surfaceSecondaryInk()
    val accent = MaterialTheme.colorScheme.primary
    val bringIntoView = remember { BringIntoViewRequester() }

    LaunchedEffect(value.text, value.selection, layout, focused) {
        val result = layout ?: return@LaunchedEffect
        if (!focused) return@LaunchedEffect
        val index = value.selection.end.coerceIn(0, result.layoutInput.text.length)
        val rect = result.getCursorRect(index)
        val extraBottom = with(density) { 72.dp.toPx() }
        bringIntoView.bringIntoView(rect.copy(bottom = rect.bottom + extraBottom))
    }

    val highlight = remember {
        var cachedSource: String? = null
        var cachedTransformed: TransformedText? = null
        VisualTransformation { input ->
            if (cachedSource == input.text && cachedTransformed != null) {
                return@VisualTransformation cachedTransformed!!
            }
            val styled = buildAnnotatedString {
                append(input)
                writingPassages(input.text).forEach { passage ->
                    val color = when (passage.kind) {
                        PassageKind.Task -> Color(0x478DD1FF)
                        PassageKind.Event -> Color(0x42BCE0FF)
                        PassageKind.Reflection -> Color(0x38DDBBEF)
                    }
                    addStyle(SpanStyle(background = color), passage.start, passage.end)
                }
            }
            TransformedText(styled, OffsetMapping.Identity).also {
                cachedSource = input.text
                cachedTransformed = it
            }
        }
    }

    val shape = RoundedCornerShape(26.dp)
    val fillBrush = remember(dark, focused) {
        val top = (if (dark) 0.10f else 0.76f) + if (focused) 0.05f else 0f
        val bottom = (if (dark) 0.05f else 0.48f) + if (focused) 0.03f else 0f
        Brush.verticalGradient(listOf(Color.White.copy(alpha = top), Color.White.copy(alpha = bottom)))
    }
    val borderBrush = remember(dark, focused) {
        val top = if (focused) 0.68f else if (dark) 0.24f else 0.36f
        val bottom = if (focused) 0.22f else if (dark) 0.08f else 0.12f
        Brush.linearGradient(listOf(Color.White.copy(alpha = top), Color.White.copy(alpha = bottom)))
    }

    Box(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(fillBrush, shape)
            .border(BorderStroke(if (focused) 1.2.dp else 1.dp, borderBrush), shape)
            .padding(20.dp),
    ) {
        if (value.text.isEmpty()) Text(
            "What's on your mind?\nA thought, a feeling, a little plan…",
            color = secondaryInk,
            style = MaterialTheme.typography.bodyLarge.copy(
                fontFamily = FontFamily.SansSerif,
                fontSize = 20.sp,
                lineHeight = 31.sp,
            ),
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
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 160.dp)
                .bringIntoViewRequester(bringIntoView)
                .onFocusChanged { focused = it.isFocused }
                .semantics { contentDescription = "Write your moment" },
            textStyle = MaterialTheme.typography.bodyLarge.copy(
                color = ink,
                fontFamily = FontFamily.SansSerif,
                fontSize = 20.sp,
                lineHeight = 31.sp,
            ),
            cursorBrush = SolidColor(accent),
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
            visualTransformation = highlight,
            onTextLayout = { layout = it },
        )
        CursorSparkles(
            burst = burst,
            enabled = enabled && value.text.isNotEmpty(),
            caretIndex = value.selection.end,
            layout = layout,
            modifier = Modifier.matchParentSize(),
        )
    }
}

@Composable
private fun CursorSparkles(
    burst: Int,
    enabled: Boolean,
    caretIndex: Int,
    layout: TextLayoutResult?,
    modifier: Modifier = Modifier,
) {
    val shimmer = remember { Animatable(1f) }
    LaunchedEffect(burst) {
        if (burst > 0) {
            shimmer.snapTo(0f)
            shimmer.animateTo(1f, tween(560))
        }
    }
    Canvas(modifier) {
        val result = layout ?: return@Canvas
        if (shimmer.value >= 1f || !enabled) return@Canvas
        val caret = result.getCursorRect(caretIndex.coerceIn(0, result.layoutInput.text.length))
        val t = shimmer.value
        val colors = listOf(Color.White, Color(0xFF9CD5FF), Color(0xFFD8EBFF), Color.White)
        repeat(4) { i ->
            val dir = if (i % 2 == 0) 1f else -1f
            val x = caret.left + dir * (6f + i * 5f + t * 18f).dp.toPx()
            val y = caret.top - (6f + t * (16f + i * 7f)).dp.toPx()
            val radius = (2.4f + (i % 3) * 0.7f).dp.toPx() * (1f - t * 0.35f)
            drawSparkle(
                Offset(x.coerceIn(5.dp.toPx(), size.width - 5.dp.toPx()), y.coerceAtLeast(5.dp.toPx())),
                radius,
                colors[i].copy(alpha = (1f - t) * 0.92f),
            )
        }
    }
}
