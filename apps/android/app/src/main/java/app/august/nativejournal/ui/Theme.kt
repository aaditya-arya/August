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

val StudioCanvasLight = Color(0xFFF8F7F4)
val StudioCardLight = Color(0xFFFFFFFF)
val StudioBorderLight = Color(0xFFE8E5DF)
val StudioInkPrimary = Color(0xFF18181B)
val StudioInkSecondary = Color(0xFF64626C)
val StudioInkMuted = Color(0xFF8C8994)
val StudioBlueAccent = Color(0xFF7C2D4A)
val StudioBlueSoft = Color(0xFFF9EEF2)
val StudioSageSoft = Color(0xFFE6F4EC)
val StudioSageInk = Color(0xFF166534)
val StudioSandSoft = Color(0xFFF2F0EC)
val StudioErrorSoft = Color(0xFFFCE6EA)
val StudioErrorInk = Color(0xFF9E2138)

val StudioCanvasDark = Color(0xFF0C0F16)
val StudioCardDark = Color(0xFF141925)
val StudioBorderDark = Color(0xFF222A3A)
val StudioInkPrimaryDark = Color(0xFFF1F5F9)
val StudioInkSecondaryDark = Color(0xFF94A3B8)

private val LightColors = lightColorScheme(
    primary = StudioBlueAccent,
    onPrimary = Color.White,
    primaryContainer = StudioBlueSoft,
    onPrimaryContainer = Color(0xFF471227),
    secondary = StudioSageSoft,
    onSecondary = StudioSageInk,
    secondaryContainer = StudioSandSoft,
    onSecondaryContainer = StudioInkPrimary,
    tertiary = StudioBlueSoft,
    onTertiary = StudioBlueAccent,
    tertiaryContainer = StudioSageSoft,
    onTertiaryContainer = StudioSageInk,
    error = StudioErrorInk,
    onError = Color.White,
    errorContainer = StudioErrorSoft,
    onErrorContainer = StudioErrorInk,
    background = StudioCanvasLight,
    onBackground = StudioInkPrimary,
    surface = StudioCardLight,
    onSurface = StudioInkPrimary,
    surfaceContainerLow = Color(0xFFF8F4EC),
    surfaceContainer = StudioCanvasLight,
    surfaceContainerHigh = Color(0xFFEDE5D8),
    onSurfaceVariant = StudioInkSecondary,
    outline = StudioBorderLight,
    outlineVariant = Color(0xFFEAE2D5),
)

private val DarkColors = darkColorScheme(
    primary = Color(0xFFF08AB0),
    onPrimary = Color(0xFF280B18),
    primaryContainer = Color(0xFF2C1927),
    onPrimaryContainer = Color(0xFFFCE4EE),
    secondary = Color(0xFF86EFAC),
    onSecondary = Color(0xFF0B2418),
    secondaryContainer = Color(0xFF1C2333),
    onSecondaryContainer = StudioInkPrimaryDark,
    tertiary = Color(0xFFCBD5E1),
    onTertiary = Color(0xFF0F172A),
    tertiaryContainer = Color(0xFF132A21),
    onTertiaryContainer = Color(0xFF86EFAC),
    error = Color(0xFFFF9AAD),
    onError = Color(0xFF470B16),
    errorContainer = Color(0xFF3F1622),
    onErrorContainer = Color(0xFFFFDCE1),
    background = StudioCanvasDark,
    onBackground = StudioInkPrimaryDark,
    surface = StudioCardDark,
    onSurface = StudioInkPrimaryDark,
    surfaceContainerLow = Color(0xFF0F131D),
    surfaceContainer = StudioCanvasDark,
    surfaceContainerHigh = Color(0xFF1C2333),
    onSurfaceVariant = StudioInkSecondaryDark,
    outline = StudioBorderDark,
    outlineVariant = Color(0xFF1C2333),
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
                displayMedium = TextStyle(fontFamily = androidx.compose.ui.text.font.FontFamily.Serif, fontSize = 42.sp, lineHeight = 46.sp, fontWeight = FontWeight.Normal, letterSpacing = (-1.0).sp),
                displaySmall = TextStyle(fontFamily = androidx.compose.ui.text.font.FontFamily.Serif, fontSize = 32.sp, lineHeight = 38.sp, fontWeight = FontWeight.Normal, letterSpacing = (-.4).sp),
                headlineLarge = TextStyle(fontFamily = androidx.compose.ui.text.font.FontFamily.Serif, fontSize = 30.sp, lineHeight = 36.sp, fontWeight = FontWeight.Normal, letterSpacing = (-.3).sp),
                headlineMedium = TextStyle(fontFamily = androidx.compose.ui.text.font.FontFamily.Serif, fontSize = 25.sp, lineHeight = 31.sp, fontWeight = FontWeight.Normal),
                headlineSmall = TextStyle(fontFamily = androidx.compose.ui.text.font.FontFamily.Serif, fontSize = 22.sp, lineHeight = 28.sp, fontWeight = FontWeight.Medium, letterSpacing = (-.2).sp),
                titleLarge = TextStyle(fontFamily = androidx.compose.ui.text.font.FontFamily.Serif, fontSize = 20.sp, lineHeight = 26.sp, fontWeight = FontWeight.Medium),
                titleMedium = TextStyle(fontSize = 16.sp, lineHeight = 22.sp, fontWeight = FontWeight.SemiBold),
                bodyLarge = TextStyle(fontSize = 16.sp, lineHeight = 25.sp),
                bodyMedium = TextStyle(fontSize = 14.sp, lineHeight = 21.sp),
                bodySmall = TextStyle(fontSize = 12.sp, lineHeight = 18.sp),
            ),
            content = content,
        )
    }
}
