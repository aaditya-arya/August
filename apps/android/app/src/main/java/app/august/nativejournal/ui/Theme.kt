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

// Studio Desk warm linen light palette
val StudioCanvasLight = Color(0xFFFAF8F5)
val StudioCardLight = Color(0xFFFFFEFD)
val StudioBorderLight = Color(0xFFE6DFD7)
val StudioInkPrimary = Color(0xFF231D20)
val StudioInkSecondary = Color(0xFF6B6367)
val StudioInkMuted = Color(0xFF8E868B)
val StudioBlueAccent = Color(0xFF8B3252)
val StudioBlueSoft = Color(0xFFF7EAEF)
val StudioSageSoft = Color(0xFFE6F3EC)
val StudioSageInk = Color(0xFF1F5438)
val StudioSandSoft = Color(0xFFF3EFEA)
val StudioErrorSoft = Color(0xFFFCE6EA)
val StudioErrorInk = Color(0xFF9E2138)

// Restored preferred dark palette from pre-brownish git history (3e69ab5~1 / 84d1edf~1)
val StudioCanvasDark = Color(0xFF10131C)
val StudioCardDark = Color(0xFF1A1E2B)
val StudioBorderDark = Color(0xFF2B3144)
val StudioInkPrimaryDark = Color(0xFFF4F6FB)
val StudioInkSecondaryDark = Color(0xFFA7AFC4)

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
    surfaceContainerLow = Color(0xFFF7F4EF),
    surfaceContainer = StudioCanvasLight,
    surfaceContainerHigh = Color(0xFFEFEAE2),
    onSurfaceVariant = StudioInkSecondary,
    outline = StudioBorderLight,
    outlineVariant = Color(0xFFEBE4DC),
)

private val DarkColors = darkColorScheme(
    primary = Color(0xFFD2B8F4),
    onPrimary = Color(0xFF1A102E),
    primaryContainer = Color(0xFF26233B),
    onPrimaryContainer = Color(0xFFEBE0FF),
    secondary = Color(0xFF9AD8B4),
    onSecondary = Color(0xFF0E261B),
    secondaryContainer = Color(0xFF23293D),
    onSecondaryContainer = StudioInkPrimaryDark,
    tertiary = Color(0xFFE5A0B5),
    onTertiary = Color(0xFF2C101B),
    tertiaryContainer = Color(0xFF182A22),
    onTertiaryContainer = Color(0xFF9AD8B4),
    error = Color(0xFFFF8C9C),
    onError = Color(0xFF470B16),
    errorContainer = Color(0xFF471B26),
    onErrorContainer = Color(0xFFFFDCE1),
    background = StudioCanvasDark,
    onBackground = StudioInkPrimaryDark,
    surface = StudioCardDark,
    onSurface = StudioInkPrimaryDark,
    surfaceContainerLow = Color(0xFF151924),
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
