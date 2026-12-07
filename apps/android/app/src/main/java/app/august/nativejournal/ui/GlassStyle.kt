package app.august.nativejournal.ui

import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ButtonColors
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.SelectableChipColors
import androidx.compose.material3.TextFieldColors
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.dp

val GlassInkDark = Color(0xFF06246B)
val BlueIceMutedInk = Color(0xFFB3CEF8)

@Composable
fun surfacePrimaryInk(): Color = when {
    LocalAugustBlueSurface.current -> Color.White
    LocalAugustDark.current -> StudioInkPrimaryDark
    else -> StudioInkPrimary
}

@Composable
fun surfaceSecondaryInk(): Color = when {
    LocalAugustBlueSurface.current -> BlueIceMutedInk
    LocalAugustDark.current -> StudioInkSecondaryDark
    else -> StudioInkSecondary
}

@Composable
fun surfaceMutedInk(): Color = when {
    LocalAugustBlueSurface.current -> Color.White.copy(alpha = 0.72f)
    LocalAugustDark.current -> Color(0xFF7B8399)
    else -> StudioInkMuted
}

@Composable
fun surfaceAccentInk(): Color = if (LocalAugustBlueSurface.current) Color.White else MaterialTheme.colorScheme.primary

@Composable
fun surfaceDividerColor(): Color = when {
    LocalAugustBlueSurface.current -> Color.White.copy(alpha = 0.18f)
    LocalAugustDark.current -> StudioBorderDark
    else -> StudioBorderLight
}

@Composable
fun surfaceTrackColor(): Color = when {
    LocalAugustBlueSurface.current -> Color.White.copy(alpha = 0.22f)
    LocalAugustDark.current -> Color.White.copy(alpha = 0.14f)
    else -> Color(0xFFE4E8F2)
}

@Composable
fun AugustBackdrop(
    blueAlpha: () -> Float = { 0f },
    modifier: Modifier = Modifier,
    content: @Composable BoxScope.() -> Unit,
) {
    val dark = LocalAugustDark.current
    Box(
        modifier
            .fillMaxSize()
            .drawWithCache {
                val studioBg = if (dark) StudioCanvasDark else StudioCanvasLight
                val blueGradient = Brush.linearGradient(
                    colors = if (dark) {
                        listOf(Color(0xFF020B26), Color(0xFF051B52), Color(0xFF0A368C), Color(0xFF1458C4))
                    } else {
                        listOf(Color(0xFF021447), Color(0xFF05297A), Color(0xFF0C4EC7), Color(0xFF1B82F2), Color(0xFF3DA7FF))
                    },
                    start = Offset(size.width * 0.15f, 0f),
                    end = Offset(size.width * 0.85f, size.height),
                )
                val azureGlow = Brush.radialGradient(
                    colors = listOf(
                        if (dark) Color(0x3D3E8EFF) else Color(0x5252C4FF),
                        Color.Transparent,
                    ),
                    center = Offset(size.width * 0.82f, size.height * 0.82f),
                    radius = size.maxDimension * 0.65f,
                )
                onDrawBehind {
                    drawRect(studioBg)
                    val a = blueAlpha().coerceIn(0f, 1f)
                    if (a > 0.002f) {
                        drawRect(blueGradient, alpha = a)
                        drawRect(azureGlow, alpha = a)
                    }
                }
            },
        content = content,
    )
}

@Composable
fun GlassCard(
    modifier: Modifier = Modifier,
    shape: Shape = RoundedCornerShape(24.dp),
    tintColor: Color? = null,
    onClick: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val dark = LocalAugustDark.current
    val blue = LocalAugustBlueSurface.current
    val fillBrush = remember(dark, blue, tintColor) {
        if (blue) {
            val topAlpha = if (dark) 0.14f else 0.18f
            val bottomAlpha = if (dark) 0.07f else 0.10f
            if (tintColor != null) {
                Brush.verticalGradient(listOf(tintColor.copy(alpha = topAlpha + 0.08f), tintColor.copy(alpha = bottomAlpha + 0.05f)))
            } else {
                Brush.verticalGradient(listOf(Color.White.copy(alpha = topAlpha), Color.White.copy(alpha = bottomAlpha)))
            }
        } else if (dark) {
            val base = tintColor?.copy(alpha = 0.22f) ?: StudioCardDark
            Brush.verticalGradient(listOf(base, base))
        } else {
            val top = tintColor?.copy(alpha = 0.10f) ?: StudioCardLight
            val bottom = tintColor?.copy(alpha = 0.06f) ?: StudioCardLight
            Brush.verticalGradient(listOf(top, bottom))
        }
    }
    val borderBrush = remember(dark, blue, tintColor) {
        when {
            blue -> Brush.linearGradient(listOf(Color.White.copy(alpha = 0.42f), Color.White.copy(alpha = 0.14f)))
            dark -> Brush.linearGradient(listOf(StudioBorderDark, StudioBorderDark))
            else -> Brush.linearGradient(listOf(StudioBorderLight, StudioBorderLight))
        }
    }
    if (onClick != null) {
        val interaction = remember { MutableInteractionSource() }
        val pressed by interaction.collectIsPressedAsState()
        val scale by animateFloatAsState(
            targetValue = if (pressed) 0.975f else 1f,
            animationSpec = spring(
                dampingRatio = Spring.DampingRatioMediumBouncy,
                stiffness = Spring.StiffnessMediumLow,
            ),
            label = "GlassCardPress",
        )
        Column(
            modifier = modifier
                .graphicsLayer { scaleX = scale; scaleY = scale }
                .clip(shape)
                .background(fillBrush, shape)
                .border(BorderStroke(1.dp, borderBrush), shape)
                .clickable(interactionSource = interaction, indication = null, onClick = onClick),
            content = content,
        )
    } else {
        Column(
            modifier = modifier
                .clip(shape)
                .background(fillBrush, shape)
                .border(BorderStroke(1.dp, borderBrush), shape),
            content = content,
        )
    }
}

@Composable
fun glassPillButtonColors(): ButtonColors = if (LocalAugustBlueSurface.current) {
    ButtonDefaults.buttonColors(
        containerColor = Color.White,
        contentColor = GlassInkDark,
        disabledContainerColor = Color.White.copy(alpha = 0.28f),
        disabledContentColor = Color.White.copy(alpha = 0.65f),
    )
} else {
    ButtonDefaults.buttonColors(
        containerColor = MaterialTheme.colorScheme.primary,
        contentColor = MaterialTheme.colorScheme.onPrimary,
        disabledContainerColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.28f),
        disabledContentColor = MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.65f),
    )
}

@Composable
fun glassTonalButtonColors(): ButtonColors = if (LocalAugustBlueSurface.current) {
    ButtonDefaults.filledTonalButtonColors(
        containerColor = Color.White.copy(alpha = 0.20f),
        contentColor = Color.White,
        disabledContainerColor = Color.White.copy(alpha = 0.10f),
        disabledContentColor = Color.White.copy(alpha = 0.45f),
    )
} else if (LocalAugustDark.current) {
    ButtonDefaults.filledTonalButtonColors(
        containerColor = Color(0xFF252B3D),
        contentColor = StudioInkPrimaryDark,
        disabledContainerColor = Color(0xFF1B1F2E),
        disabledContentColor = StudioInkSecondaryDark.copy(alpha = 0.5f),
    )
} else {
    ButtonDefaults.filledTonalButtonColors(
        containerColor = Color(0xFFEBEFF7),
        contentColor = StudioInkPrimary,
        disabledContainerColor = Color(0xFFF2F4F8),
        disabledContentColor = StudioInkMuted,
    )
}

@Composable
fun GlassFieldColors(): TextFieldColors = if (LocalAugustBlueSurface.current) {
    OutlinedTextFieldDefaults.colors(
        focusedTextColor = Color.White,
        unfocusedTextColor = Color.White,
        disabledTextColor = Color.White.copy(alpha = 0.6f),
        cursorColor = Color.White,
        focusedContainerColor = Color.White.copy(alpha = 0.16f),
        unfocusedContainerColor = Color.White.copy(alpha = 0.12f),
        disabledContainerColor = Color.White.copy(alpha = 0.06f),
        focusedBorderColor = Color.White.copy(alpha = 0.72f),
        unfocusedBorderColor = Color.White.copy(alpha = 0.30f),
        focusedLeadingIconColor = Color.White,
        unfocusedLeadingIconColor = Color.White.copy(alpha = 0.80f),
        focusedTrailingIconColor = Color.White,
        unfocusedTrailingIconColor = Color.White.copy(alpha = 0.80f),
        focusedLabelColor = Color.White,
        unfocusedLabelColor = Color.White.copy(alpha = 0.80f),
        focusedPlaceholderColor = Color.White.copy(alpha = 0.68f),
        unfocusedPlaceholderColor = Color.White.copy(alpha = 0.68f),
    )
} else {
    val ink = surfacePrimaryInk()
    val secondary = surfaceSecondaryInk()
    val container = if (LocalAugustDark.current) Color(0xFF1F2434) else Color.White
    OutlinedTextFieldDefaults.colors(
        focusedTextColor = ink,
        unfocusedTextColor = ink,
        disabledTextColor = secondary.copy(alpha = 0.6f),
        cursorColor = MaterialTheme.colorScheme.primary,
        focusedContainerColor = container,
        unfocusedContainerColor = container,
        disabledContainerColor = container.copy(alpha = 0.6f),
        focusedBorderColor = MaterialTheme.colorScheme.primary,
        unfocusedBorderColor = surfaceDividerColor(),
        focusedLeadingIconColor = MaterialTheme.colorScheme.primary,
        unfocusedLeadingIconColor = secondary,
        focusedTrailingIconColor = MaterialTheme.colorScheme.primary,
        unfocusedTrailingIconColor = secondary,
        focusedLabelColor = MaterialTheme.colorScheme.primary,
        unfocusedLabelColor = secondary,
        focusedPlaceholderColor = secondary.copy(alpha = 0.72f),
        unfocusedPlaceholderColor = secondary.copy(alpha = 0.72f),
    )
}

@Composable
fun GlassChipColors(): SelectableChipColors = if (LocalAugustBlueSurface.current) {
    FilterChipDefaults.filterChipColors(
        containerColor = Color.White.copy(alpha = 0.12f),
        labelColor = Color.White,
        iconColor = Color.White,
        selectedContainerColor = Color.White,
        selectedLabelColor = GlassInkDark,
        selectedLeadingIconColor = GlassInkDark,
    )
} else {
    FilterChipDefaults.filterChipColors(
        containerColor = if (LocalAugustDark.current) StudioCardDark else Color.White,
        labelColor = surfaceSecondaryInk(),
        iconColor = surfaceSecondaryInk(),
        selectedContainerColor = if (LocalAugustDark.current) Color(0xFF5A9BFF) else StudioBlueAccent,
        selectedLabelColor = if (LocalAugustDark.current) Color(0xFF071A40) else Color.White,
        selectedLeadingIconColor = if (LocalAugustDark.current) Color(0xFF071A40) else Color.White,
    )
}

@Composable
fun glassChipBorder(selected: Boolean): BorderStroke = if (LocalAugustBlueSurface.current) {
    BorderStroke(1.dp, if (selected) Color.White else Color.White.copy(alpha = 0.34f))
} else {
    BorderStroke(
        1.dp,
        if (selected) Color.Transparent else surfaceDividerColor(),
    )
}

@Composable
fun AugustCrestMark(modifier: Modifier = Modifier, tint: Color = Color.White) {
    Canvas(modifier) {
        val w = size.width
        val h = size.height
        val stroke = Stroke(width = (size.minDimension * 0.08f).coerceAtLeast(1.5.dp.toPx()), cap = StrokeCap.Round)
        drawRoundRect(
            color = tint,
            topLeft = Offset(w * 0.22f, h * 0.14f),
            size = Size(w * 0.56f, h * 0.72f),
            cornerRadius = CornerRadius(w * 0.28f, w * 0.28f),
            style = stroke,
        )
        drawCircle(
            color = tint,
            radius = size.minDimension * 0.14f,
            center = Offset(w * 0.5f, h * 0.5f),
        )
    }
}
