package app.august.nativejournal.ui

import android.app.Activity
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import androidx.core.view.WindowCompat

val LocalAugustDark = compositionLocalOf { false }
val LocalAugustBlueSurface = compositionLocalOf { false }

val StudioCanvasLight = Color(0xFFF5F6F8)
val StudioCardLight = Color(0xFFFFFFFF)
val StudioBorderLight = Color(0xFFE6E8F0)
val StudioInkPrimary = Color(0xFF141720)
val StudioInkSecondary = Color(0xFF5A6173)
val StudioInkMuted = Color(0xFF838A9C)
val StudioBlueAccent = Color(0xFF1D5CE5)
val StudioBlueSoft = Color(0xFFEBF3FF)
val StudioErrorSoft = Color(0xFFFEECEE)
val StudioErrorInk = Color(0xFFC62840)

val StudioCanvasDark = Color(0xFF10131C)
val StudioCardDark = Color(0xFF1A1E2B)
val StudioBorderDark = Color(0xFF2B3144)
val StudioInkPrimaryDark = Color(0xFFF4F6FB)
val StudioInkSecondaryDark = Color(0xFFA7AFC4)

private val LightColors = lightColorScheme(
    primary = StudioBlueAccent,
    onPrimary = Color.White,
    primaryContainer = StudioBlueSoft,
    onPrimaryContainer = Color(0xFF0E3388),
    secondary = Color(0xFFE8EEFA),
    onSecondary = StudioInkPrimary,
    secondaryContainer = Color(0xFFF0F2F7),
    onSecondaryContainer = StudioInkPrimary,
    tertiary = StudioBlueSoft,
    onTertiary = StudioBlueAccent,
    tertiaryContainer = Color(0xFFE6ECFA),
    onTertiaryContainer = Color(0xFF18306B),
    error = StudioErrorInk,
    onError = Color.White,
    errorContainer = StudioErrorSoft,
    onErrorContainer = StudioErrorInk,
    background = StudioCanvasLight,
    onBackground = StudioInkPrimary,
    surface = StudioCardLight,
    onSurface = StudioInkPrimary,
    surfaceContainerLow = Color(0xFFF8F9FC),
    surfaceContainer = StudioCanvasLight,
    surfaceContainerHigh = Color(0xFFEDF0F6),
    onSurfaceVariant = StudioInkSecondary,
    outline = StudioBorderLight,
    outlineVariant = Color(0xFFECEEF4),
)

private val DarkColors = darkColorScheme(
    primary = Color(0xFF5A9BFF),
    onPrimary = Color(0xFF071A40),
    primaryContainer = Color(0xFF1E2D52),
    onPrimaryContainer = Color(0xFFDCE8FF),
    secondary = Color(0xFF9FB8F5),
    onSecondary = Color(0xFF121C36),
    secondaryContainer = Color(0xFF23293D),
    onSecondaryContainer = StudioInkPrimaryDark,
    tertiary = Color(0xFF7CB4FF),
    onTertiary = Color(0xFF082047),
    tertiaryContainer = Color(0xFF1B2742),
    onTertiaryContainer = Color(0xFFD6E7FF),
    error = Color(0xFFFF8C9C),
    onError = Color(0xFF470B16),
    errorContainer = Color(0xFF4F1D29),
    onErrorContainer = Color(0xFFFFDCE1),
    background = StudioCanvasDark,
    onBackground = StudioInkPrimaryDark,
    surface = StudioCardDark,
    onSurface = StudioInkPrimaryDark,
    surfaceContainerLow = Color(0xFF161A26),
    surfaceContainer = StudioCanvasDark,
    surfaceContainerHigh = Color(0xFF232839),
    onSurfaceVariant = StudioInkSecondaryDark,
    outline = StudioBorderDark,
    outlineVariant = Color(0xFF232839),
)

@Composable
fun AugustTheme(
    appearance: String,
    styleSystemBars: Boolean = true,
    lightSystemBars: Boolean = false,
    content: @Composable () -> Unit,
) {
    val dark = when (appearance) {
        "dark" -> true
        "light" -> false
        else -> isSystemInDarkTheme()
    }
    val view = LocalView.current
    if (styleSystemBars && !view.isInEditMode) DisposableEffect(view, dark, lightSystemBars) {
        (view.context as? Activity)?.window?.let { window ->
            WindowCompat.enableEdgeToEdge(window)
            WindowCompat.getInsetsController(window, view).apply {
                isAppearanceLightStatusBars = lightSystemBars
                isAppearanceLightNavigationBars = lightSystemBars
            }
        }
        onDispose { }
    }
    CompositionLocalProvider(LocalAugustDark provides dark) {
        MaterialTheme(
            colorScheme = if (dark) DarkColors else LightColors,
            typography = Typography(
                displayMedium = TextStyle(fontSize = 44.sp, lineHeight = 48.sp, fontWeight = FontWeight.Light, letterSpacing = (-1.5).sp),
                displaySmall = TextStyle(fontSize = 32.sp, lineHeight = 38.sp, fontWeight = FontWeight.Light, letterSpacing = (-.6).sp),
                headlineLarge = TextStyle(fontSize = 30.sp, lineHeight = 36.sp, fontWeight = FontWeight.Normal, letterSpacing = (-.5).sp),
                headlineMedium = TextStyle(fontSize = 26.sp, lineHeight = 32.sp, fontWeight = FontWeight.Normal),
                headlineSmall = TextStyle(fontSize = 22.sp, lineHeight = 29.sp, fontWeight = FontWeight.Medium, letterSpacing = (-.2).sp),
                titleLarge = TextStyle(fontSize = 20.sp, lineHeight = 26.sp, fontWeight = FontWeight.Medium),
                titleMedium = TextStyle(fontSize = 16.sp, lineHeight = 22.sp, fontWeight = FontWeight.SemiBold),
                bodyLarge = TextStyle(fontSize = 16.sp, lineHeight = 25.sp),
                bodyMedium = TextStyle(fontSize = 14.sp, lineHeight = 21.sp),
                bodySmall = TextStyle(fontSize = 12.sp, lineHeight = 18.sp),
            ),
            content = content,
        )
    }
}
