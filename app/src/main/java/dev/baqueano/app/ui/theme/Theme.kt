package dev.baqueano.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable

private val ColorScheme = darkColorScheme(
    primary = BaqueanoColors.primary,
    onPrimary = BaqueanoColors.onPrimary,
    background = BaqueanoColors.background,
    onBackground = BaqueanoColors.onBackground,
    surface = BaqueanoColors.surface,
    onSurface = BaqueanoColors.onSurface,
)

/** The app has a single dark theme, whatever the system setting is. */
@Composable
fun BaqueanoTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = ColorScheme,
        typography = BaqueanoTypography,
        content = content,
    )
}
