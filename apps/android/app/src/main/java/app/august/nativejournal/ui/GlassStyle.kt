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

val GlassInkDark = Color(0xFF2B3154)

@Composable
fun AugustBackdrop(modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    val dark = LocalAugustDark.current
    Box(
        modifier
            .fillMaxSize()
            .drawWithCache {
                val baseBrush = Brush.linearGradient(
                    colors = if (dark) {
                        listOf(Color(0xFF131629), Color(0xFF1D2038), Color(0xFF261F36), Color(0xFF15192E))
                    } else {
                        listOf(Color(0xFF7E8AC2), Color(0xFF989FCC), Color(0xFFB9B2D3), Color(0xFF8A93C6))
                    },
                    start = Offset.Zero,
                    end = Offset(size.width, size.height),
                )
                val blushGlow = Brush.radialGradient(
                    colors = listOf(
                        if (dark) Color(0x526B3F56) else Color(0xA6E7BCC6),
                        Color.Transparent,
                    ),
                    center = Offset(size.width * 0.10f, size.height * 0.78f),
                    radius = size.maxDimension * 0.72f,
                )
                val mistGlow = Brush.radialGradient(
                    colors = listOf(
                        if (dark) Color(0x4D3A447A) else Color(0x73D2C7E5),
                        Color.Transparent,
                    ),
                    center = Offset(size.width * 0.88f, size.height * 0.14f),
                    radius = size.maxDimension * 0.64f,
                )
                onDrawBehind {
                    drawRect(baseBrush)
                    drawRect(blushGlow)
                    drawRect(mistGlow)
                }
            },
        content = content,
    )
}

@Composable
fun GlassCard(
    modifier: Modifier = Modifier,
    shape: Shape = RoundedCornerShape(26.dp),
    tintColor: Color? = null,
    onClick: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val dark = LocalAugustDark.current
    val topAlpha = if (dark) 0.12f else 0.22f
    val bottomAlpha = if (dark) 0.06f else 0.11f
    val borderTop = if (dark) 0.28f else 0.48f
    val borderBottom = if (dark) 0.08f else 0.14f
    val fillBrush = remember(dark, tintColor) {
        if (tintColor != null) {
            Brush.verticalGradient(listOf(tintColor.copy(alpha = topAlpha + 0.06f), tintColor.copy(alpha = bottomAlpha + 0.04f)))
        } else {
            Brush.verticalGradient(listOf(Color.White.copy(alpha = topAlpha), Color.White.copy(alpha = bottomAlpha)))
        }
    }
    val borderBrush = remember(dark) {
        Brush.linearGradient(
            listOf(Color.White.copy(alpha = borderTop), Color.White.copy(alpha = borderBottom))
        )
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
fun glassPillButtonColors(): ButtonColors = ButtonDefaults.buttonColors(
    containerColor = Color.White,
    contentColor = GlassInkDark,
    disabledContainerColor = Color.White.copy(alpha = 0.26f),
    disabledContentColor = Color.White.copy(alpha = 0.65f),
)

@Composable
fun glassTonalButtonColors(): ButtonColors = ButtonDefaults.filledTonalButtonColors(
    containerColor = Color.White.copy(alpha = 0.20f),
    contentColor = Color.White,
    disabledContainerColor = Color.White.copy(alpha = 0.10f),
    disabledContentColor = Color.White.copy(alpha = 0.45f),
)

@Composable
fun GlassFieldColors(): TextFieldColors = OutlinedTextFieldDefaults.colors(
    focusedTextColor = Color.White,
    unfocusedTextColor = Color.White,
    disabledTextColor = Color.White.copy(alpha = 0.6f),
    cursorColor = Color.White,
    focusedContainerColor = Color.White.copy(alpha = if (LocalAugustDark.current) 0.12f else 0.18f),
    unfocusedContainerColor = Color.White.copy(alpha = if (LocalAugustDark.current) 0.08f else 0.13f),
    disabledContainerColor = Color.White.copy(alpha = 0.06f),
    focusedBorderColor = Color.White.copy(alpha = 0.65f),
    unfocusedBorderColor = Color.White.copy(alpha = 0.28f),
    focusedLeadingIconColor = Color.White,
    unfocusedLeadingIconColor = Color.White.copy(alpha = 0.78f),
    focusedTrailingIconColor = Color.White,
    unfocusedTrailingIconColor = Color.White.copy(alpha = 0.78f),
    focusedLabelColor = Color.White,
    unfocusedLabelColor = Color.White.copy(alpha = 0.78f),
    focusedPlaceholderColor = Color.White.copy(alpha = 0.68f),
    unfocusedPlaceholderColor = Color.White.copy(alpha = 0.68f),
)

@Composable
fun GlassChipColors(): SelectableChipColors = FilterChipDefaults.filterChipColors(
    containerColor = Color.White.copy(alpha = if (LocalAugustDark.current) 0.09f else 0.14f),
    labelColor = Color.White,
    iconColor = Color.White,
    selectedContainerColor = Color.White,
    selectedLabelColor = GlassInkDark,
    selectedLeadingIconColor = GlassInkDark,
)

@Composable
fun glassChipBorder(selected: Boolean): BorderStroke = BorderStroke(
    1.dp,
    if (selected) Color.White else Color.White.copy(alpha = if (LocalAugustDark.current) 0.22f else 0.34f),
)

@Composable
fun AugustCrestMark(modifier: Modifier = Modifier) {
    Canvas(modifier) {
        val w = size.width
        val h = size.height
        val stroke = Stroke(width = (size.minDimension * 0.08f).coerceAtLeast(1.5.dp.toPx()), cap = StrokeCap.Round)
        drawRoundRect(
            color = Color.White,
            topLeft = Offset(w * 0.22f, h * 0.14f),
            size = Size(w * 0.56f, h * 0.72f),
            cornerRadius = CornerRadius(w * 0.28f, w * 0.28f),
            style = stroke,
        )
        drawCircle(
            color = Color.White,
            radius = size.minDimension * 0.14f,
            center = Offset(w * 0.5f, h * 0.5f),
        )
    }
}
