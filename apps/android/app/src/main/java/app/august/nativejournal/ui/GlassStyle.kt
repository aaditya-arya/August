package app.august.nativejournal.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ButtonColors
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.SelectableChipColors
import androidx.compose.material3.Text
import androidx.compose.material3.TextFieldColors
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

val GlassInkDark = Color(0xFF2B3154)

@Composable
fun AugustBackdrop(modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    val dark = LocalAugustDark.current
    val infinite = rememberInfiniteTransition(label = "AuroraDrift")
    val driftA by infinite.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(12_000, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "AuroraDriftA",
    )
    val driftB by infinite.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(16_000, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "AuroraDriftB",
    )
    Box(modifier.fillMaxSize()) {
        Canvas(Modifier.fillMaxSize()) {
            val baseColors = if (dark) {
                listOf(Color(0xFF131629), Color(0xFF1D2038), Color(0xFF261F36), Color(0xFF15192E))
            } else {
                listOf(Color(0xFF7E8AC2), Color(0xFF989FCC), Color(0xFFB9B2D3), Color(0xFF8A93C6))
            }
            drawRect(
                Brush.linearGradient(
                    colors = baseColors,
                    start = Offset(0f, 0f),
                    end = Offset(size.width, size.height),
                )
            )
            // Breathing lower-left blush rose bloom
            drawRect(
                Brush.radialGradient(
                    colors = listOf(
                        if (dark) Color(0x576B3F56) else Color(0xADE7BCC6),
                        Color.Transparent,
                    ),
                    center = Offset(
                        size.width * (0.08f + driftA * 0.14f),
                        size.height * (0.76f - driftB * 0.10f),
                    ),
                    radius = size.maxDimension * (0.70f + driftA * 0.08f),
                )
            )
            // Breathing upper-right soft lilac pearl mist
            drawRect(
                Brush.radialGradient(
                    colors = listOf(
                        if (dark) Color(0x523A447A) else Color(0x7AD2C7E5),
                        Color.Transparent,
                    ),
                    center = Offset(
                        size.width * (0.88f - driftB * 0.12f),
                        size.height * (0.14f + driftA * 0.08f),
                    ),
                    radius = size.maxDimension * (0.62f + driftB * 0.07f),
                )
            )
        }
        content()
    }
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
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (onClick != null && pressed) 0.975f else 1f,
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioMediumBouncy,
            stiffness = Spring.StiffnessMediumLow,
        ),
        label = "GlassCardPress",
    )
    val topAlpha = if (dark) 0.12f else 0.22f
    val bottomAlpha = if (dark) 0.06f else 0.11f
    val borderTop = if (dark) 0.28f else 0.48f
    val borderBottom = if (dark) 0.08f else 0.14f
    val fillBrush = if (tintColor != null) {
        Brush.verticalGradient(listOf(tintColor.copy(alpha = topAlpha + 0.06f), tintColor.copy(alpha = bottomAlpha + 0.04f)))
    } else {
        Brush.verticalGradient(listOf(Color.White.copy(alpha = topAlpha), Color.White.copy(alpha = bottomAlpha)))
    }
    val borderBrush = Brush.linearGradient(
        listOf(Color.White.copy(alpha = borderTop), Color.White.copy(alpha = borderBottom))
    )
    val shaped = modifier
        .graphicsLayer {
            if (onClick != null) {
                scaleX = scale
                scaleY = scale
            }
        }
        .clip(shape)
        .background(fillBrush, shape)
        .border(BorderStroke(1.dp, borderBrush), shape)
    val finalModifier = if (onClick != null) {
        shaped.clickable(interactionSource = interaction, indication = null, onClick = onClick)
    } else {
        shaped
    }
    Column(modifier = finalModifier, content = content)
}

@Composable
fun LuminousOrbitalAura(
    progress: Float,
    modifier: Modifier = Modifier,
    orbSize: Dp = 152.dp,
    showLabels: Boolean = true,
    centerContent: @Composable BoxScope.() -> Unit,
) {
    val dark = LocalAugustDark.current
    val blush = MaterialTheme.colorScheme.secondary
    val periwinkle = MaterialTheme.colorScheme.tertiary
    val animatedProgress by animateFloatAsState(
        targetValue = progress.coerceIn(0.08f, 1f),
        animationSpec = tween(900, easing = FastOutSlowInEasing),
        label = "OrbitalProgress",
    )
    val infinite = rememberInfiniteTransition(label = "OrbitalMotion")
    val orbitAngle by infinite.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(tween(24_000, easing = LinearEasing)),
        label = "OrbitAngle",
    )
    val breath by infinite.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            tween(4_200, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "OrbitalBreath",
    )

    Box(modifier, contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val center = Offset(size.width / 2f, size.height / 2f)
            val outerR = size.minDimension * 0.45f
            val arcR = size.minDimension * 0.365f
            val innerR = size.minDimension * 0.32f

            // Soft breathing ambient aura behind the orb
            drawCircle(
                Brush.radialGradient(
                    colors = listOf(
                        Color.White.copy(alpha = (if (dark) 0.14f else 0.24f) + breath * 0.08f),
                        blush.copy(alpha = (if (dark) 0.10f else 0.18f) + breath * 0.05f),
                        Color.Transparent,
                    ),
                    center = center,
                    radius = outerR * (1.02f + breath * 0.06f),
                ),
                radius = outerR * 1.12f,
                center = center,
            )

            // Concentric hairline orbital rings
            drawCircle(
                color = Color.White.copy(alpha = if (dark) 0.18f else 0.28f),
                radius = outerR,
                center = center,
                style = Stroke(width = 1.dp.toPx()),
            )
            drawCircle(
                color = Color.White.copy(alpha = if (dark) 0.10f else 0.16f),
                radius = innerR,
                center = center,
                style = Stroke(width = 1.dp.toPx()),
            )

            // Track for the progress arc
            drawCircle(
                color = Color.White.copy(alpha = 0.12f),
                radius = arcR,
                center = center,
                style = Stroke(width = 3.5.dp.toPx()),
            )

            // Luminous gradient progress sweep arc
            val sweep = 360f * animatedProgress
            val topLeft = Offset(center.x - arcR, center.y - arcR)
            val arcSize = Size(arcR * 2f, arcR * 2f)
            drawArc(
                brush = Brush.sweepGradient(
                    colors = listOf(periwinkle, Color.White, blush, Color.White),
                    center = center,
                ),
                startAngle = -90f,
                sweepAngle = sweep,
                useCenter = false,
                topLeft = topLeft,
                size = arcSize,
                style = Stroke(width = 4.dp.toPx(), cap = StrokeCap.Round),
            )

            // Glowing tip orb at the end of the progress arc
            val tipRad = (-90f + sweep) * (PI / 180.0)
            val tip = Offset(
                center.x + (arcR * cos(tipRad)).toFloat(),
                center.y + (arcR * sin(tipRad)).toFloat(),
            )
            drawCircle(Color.White.copy(alpha = 0.32f + breath * 0.16f), radius = 8.5.dp.toPx(), center = tip)
            drawCircle(Color.White, radius = 4.dp.toPx(), center = tip)

            // Orbiting luminous sparkle particles
            val rad1 = orbitAngle * (PI / 180.0)
            val rad2 = (orbitAngle + 165f) * (PI / 180.0)
            val p1 = Offset(center.x + (outerR * cos(rad1)).toFloat(), center.y + (outerR * sin(rad1)).toFloat())
            val p2 = Offset(center.x + (outerR * cos(rad2)).toFloat(), center.y + (outerR * sin(rad2)).toFloat())
            drawSparkle(p1, 5.dp.toPx(), Color.White.copy(alpha = 0.85f))
            drawSparkle(p2, 3.8.dp.toPx(), blush.copy(alpha = 0.85f))
        }
        if (showLabels) {
            Text(
                "MOMENTS",
                modifier = Modifier.align(Alignment.TopCenter).padding(top = 1.dp),
                style = MaterialTheme.typography.labelSmall.copy(letterSpacing = 1.6.sp, fontSize = 9.sp),
                color = Color.White.copy(alpha = 0.72f),
            )
            Text(
                "REFLECTIONS",
                modifier = Modifier.align(Alignment.BottomCenter).padding(bottom = 1.dp),
                style = MaterialTheme.typography.labelSmall.copy(letterSpacing = 1.6.sp, fontSize = 9.sp),
                color = Color.White.copy(alpha = 0.72f),
            )
        }
        Box(
            Modifier
                .size(orbSize)
                .clip(CircleShape)
                .background(
                    Brush.radialGradient(
                        colors = listOf(
                            Color.White.copy(alpha = if (dark) 0.18f else 0.34f),
                            Color.White.copy(alpha = if (dark) 0.08f else 0.14f),
                        ),
                    ),
                    CircleShape,
                )
                .border(
                    BorderStroke(
                        1.2.dp,
                        Brush.linearGradient(
                            listOf(Color.White.copy(alpha = 0.65f), Color.White.copy(alpha = 0.20f))
                        ),
                    ),
                    CircleShape,
                ),
            contentAlignment = Alignment.Center,
            content = centerContent,
        )
    }
}

@Composable
fun glassPillButtonColors(): ButtonColors = ButtonDefaults.buttonColors(
    containerColor = Color.White,
    contentColor = GlassInkDark,
    disabledContainerColor = Color.White.copy(alpha = 0.35f),
    disabledContentColor = GlassInkDark.copy(alpha = 0.55f),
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
fun AugustSparkline(values: List<Float>, modifier: Modifier = Modifier) {
    val safe = if (values.size >= 2) values else listOf(0.32f, 0.48f, 0.41f, 0.66f, 0.54f, 0.74f)
    val blush = MaterialTheme.colorScheme.secondary
    val reveal = remember { Animatable(0f) }
    LaunchedEffect(safe) {
        reveal.snapTo(0f)
        reveal.animateTo(1f, tween(850, easing = FastOutSlowInEasing))
    }
    val infinite = rememberInfiniteTransition(label = "SparklinePulse")
    val pulse by infinite.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(2_200, easing = FastOutSlowInEasing), RepeatMode.Reverse),
        label = "SparklineOrbPulse",
    )
    Canvas(modifier) {
        val w = size.width
        val h = size.height
        val padY = 6.dp.toPx()
        val usableH = (h - padY * 2).coerceAtLeast(4f)
        fun point(i: Int, v: Float): Offset {
            val x = (i.toFloat() / (safe.size - 1).coerceAtLeast(1)) * (w - 8.dp.toPx()) + 2.dp.toPx()
            val y = padY + (1f - v.coerceIn(0.05f, 0.95f)) * usableH
            return Offset(x, y)
        }
        val primary = Path()
        val secondary = Path()
        safe.forEachIndexed { idx, v ->
            val p = point(idx, v)
            val p2 = point(idx, (v * 0.78f + 0.10f).coerceIn(0.08f, 0.92f))
            if (idx == 0) {
                primary.moveTo(p.x, p.y)
                secondary.moveTo(p2.x, p2.y)
            } else {
                val prev = point(idx - 1, safe[idx - 1])
                val prev2 = point(idx - 1, (safe[idx - 1] * 0.78f + 0.10f).coerceIn(0.08f, 0.92f))
                val midX = (prev.x + p.x) / 2f
                primary.cubicTo(midX, prev.y, midX, p.y, p.x, p.y)
                secondary.cubicTo(midX, prev2.y, midX, p2.y, p2.x, p2.y)
            }
        }
        clipRect(right = w * reveal.value) {
            drawPath(secondary, blush.copy(alpha = 0.55f), style = Stroke(width = 1.4.dp.toPx(), cap = StrokeCap.Round))
            drawPath(primary, Color.White.copy(alpha = 0.92f), style = Stroke(width = 2.dp.toPx(), cap = StrokeCap.Round))
        }
        if (reveal.value > 0.85f) {
            val end = point(safe.lastIndex, safe.last())
            drawCircle(
                Color.White.copy(alpha = 0.22f + pulse * 0.26f),
                radius = (6.dp + 4.dp * pulse).toPx(),
                center = end,
            )
            drawCircle(Color.White, radius = 3.2.dp.toPx(), center = end)
        }
    }
}

@Composable
fun AugustTimelineBars(values: List<Float>, modifier: Modifier = Modifier) {
    val safe = if (values.isNotEmpty()) values else listOf(0.45f, 0.72f, 0.35f, 0.85f, 0.58f, 0.42f, 0.78f)
    val blush = MaterialTheme.colorScheme.secondary
    val reveal = remember { Animatable(0f) }
    LaunchedEffect(safe) {
        reveal.snapTo(0f)
        reveal.animateTo(1f, tween(750, easing = FastOutSlowInEasing))
    }
    val infinite = rememberInfiniteTransition(label = "TimelinePulse")
    val pulse by infinite.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(2_400, easing = FastOutSlowInEasing), RepeatMode.Reverse),
        label = "TimelineOrbPulse",
    )
    Canvas(modifier) {
        val count = safe.size.coerceAtMost(8)
        val step = size.width / count.coerceAtLeast(1)
        val midY = size.height * 0.52f
        drawLine(
            Color.White.copy(alpha = 0.18f),
            Offset(0f, midY),
            Offset(size.width, midY),
            strokeWidth = 1.dp.toPx(),
        )
        for (i in 0 until count) {
            val progress = ((reveal.value * count - i).coerceIn(0f, 1f))
            if (progress <= 0f) continue
            val v = safe[i].coerceIn(0.18f, 1f)
            val fullWidth = (step * 0.64f).coerceAtLeast(6.dp.toPx())
            val barWidth = fullWidth * progress
            val barHeight = 4.5.dp.toPx()
            val yOffset = (midY + ((i % 3) - 1) * (size.height * 0.22f) * v - barHeight / 2f)
                .coerceIn(2f, size.height - barHeight - 2f)
            val x = i * step + (step - fullWidth) / 2f
            val color = if (i % 3 == 1) blush.copy(alpha = 0.90f) else Color.White.copy(alpha = 0.92f)
            drawRoundRect(
                color = color,
                topLeft = Offset(x, yOffset),
                size = Size(barWidth, barHeight),
                cornerRadius = CornerRadius(barHeight / 2f, barHeight / 2f),
            )
            if (i == count - 1 && progress > 0.8f) {
                drawCircle(
                    Color.White.copy(alpha = 0.24f + pulse * 0.24f),
                    radius = (4.5.dp + 3.dp * pulse).toPx(),
                    center = Offset(x + barWidth / 2f, yOffset + barHeight / 2f),
                )
            }
        }
    }
}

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
