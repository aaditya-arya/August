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

private val LightColors = lightColorScheme(
    primary = Color(0xFFFFFFFF),
    onPrimary = Color(0xFF2B3154),
    primaryContainer = Color(0x38FFFFFF),
    onPrimaryContainer = Color(0xFFFFFFFF),
    secondary = Color(0xFFF6D2DA),
    onSecondary = Color(0xFF3E2230),
    secondaryContainer = Color(0x38F6D2DA),
    onSecondaryContainer = Color(0xFFFFFFFF),
    tertiary = Color(0xFFD6DEFF),
    onTertiary = Color(0xFF222A52),
    tertiaryContainer = Color(0x38D6DEFF),
    onTertiaryContainer = Color(0xFFFFFFFF),
    error = Color(0xFFFFCED9),
    onError = Color(0xFF4F1322),
    errorContainer = Color(0xCC6E2C42),
    onErrorContainer = Color(0xFFFFEDF1),
    background = Color(0xFF8C94C8),
    onBackground = Color(0xFFFFFFFF),
    surface = Color(0xFF4A5280),
    onSurface = Color(0xFFFFFFFF),
    surfaceContainerLow = Color(0xFF545C8B),
    surfaceContainer = Color(0xFF474F7A),
    surfaceContainerHigh = Color(0xFF606898),
    onSurfaceVariant = Color(0xFFE3E6FA),
    outline = Color(0x73FFFFFF),
    outlineVariant = Color(0x3DFFFFFF),
)

private val DarkColors = darkColorScheme(
    primary = Color(0xFFF4F3FF),
    onPrimary = Color(0xFF1A1E38),
    primaryContainer = Color(0x28FFFFFF),
    onPrimaryContainer = Color(0xFFF4F3FF),
    secondary = Color(0xFFF0BFC9),
    onSecondary = Color(0xFF331823),
    secondaryContainer = Color(0x2EF0BFC9),
    onSecondaryContainer = Color(0xFFF9E5EA),
    tertiary = Color(0xFFBFCBFF),
    onTertiary = Color(0xFF1A2245),
    tertiaryContainer = Color(0x2EBFCBFF),
    onTertiaryContainer = Color(0xFFE7ECFF),
    error = Color(0xFFF7A6B6),
    onError = Color(0xFF420D18),
    errorContainer = Color(0xCC5B1F31),
    onErrorContainer = Color(0xFFFFE1E7),
    background = Color(0xFF15182B),
    onBackground = Color(0xFFF5F4FA),
    surface = Color(0xFF1A1E34),
    onSurface = Color(0xFFF5F4FA),
    surfaceContainerLow = Color(0xFF232844),
    surfaceContainer = Color(0xFF1E223B),
    surfaceContainerHigh = Color(0xFF2D3354),
    onSurfaceVariant = Color(0xFFC0C4DF),
    outline = Color(0x52FFFFFF),
    outlineVariant = Color(0x26FFFFFF),
)

@Composable
fun AugustTheme(appearance: String, styleSystemBars: Boolean = true, content: @Composable () -> Unit) {
    val dark = when (appearance) {
        "dark" -> true
        "light" -> false
        else -> isSystemInDarkTheme()
    }
    val view = LocalView.current
    if (styleSystemBars && !view.isInEditMode) DisposableEffect(view, dark) {
        (view.context as? Activity)?.window?.let { window ->
            WindowCompat.enableEdgeToEdge(window)
            WindowCompat.getInsetsController(window, view).apply {
                isAppearanceLightStatusBars = false
                isAppearanceLightNavigationBars = false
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
