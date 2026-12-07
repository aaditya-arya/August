package app.august.nativejournal.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import app.august.nativejournal.*
import kotlinx.coroutines.launch

@Composable
internal fun AppUpdateCard(updater: AppUpdateViewModel = viewModel()) {
    val state by updater.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    DisposableEffect(lifecycle) {
        val observer = LifecycleEventObserver { _, event -> if (event == Lifecycle.Event.ON_RESUME) updater.resumeDownload() }
        lifecycle.addObserver(observer)
        updater.resumeDownload()
        onDispose { lifecycle.removeObserver(observer) }
    }
    val primary = surfacePrimaryInk()
    val secondary = surfaceSecondaryInk()
    GlassCard(Modifier.fillMaxWidth()) {
        Column(Modifier.fillMaxWidth().padding(20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("App updates", style = MaterialTheme.typography.titleLarge, color = primary)
            Text(
                state.release?.let { "August ${it.version}" } ?: "Installed · ${BuildConfig.VERSION_NAME}",
                color = primary.copy(alpha = 0.88f),
            )
            Text(
                state.message ?: when (state.phase) {
                    UpdatePhase.Idle -> "Download and install new versions here. Your journal stays in place."
                    UpdatePhase.Checking -> "Checking for updates…"
                    UpdatePhase.Current -> "You're up to date."
                    UpdatePhase.Available -> "An update is available."
                    UpdatePhase.Preparing -> "Starting the download…"
                    UpdatePhase.Downloading -> "Downloading · ${(state.progress * 100).toInt()}%"
                    UpdatePhase.Verifying -> "Verifying the update…"
                    UpdatePhase.Ready -> "Ready to install. Android may ask you to allow updates from August."
                    UpdatePhase.Error -> "Couldn't check for an update. Try again."
                },
                style = MaterialTheme.typography.bodyMedium,
                color = secondary,
            )
            if (state.phase == UpdatePhase.Downloading) {
                LinearProgressIndicator(
                    progress = { state.progress },
                    color = surfaceAccentInk(),
                    trackColor = surfaceTrackColor(),
                    modifier = Modifier.fillMaxWidth(),
                )
            }
            if (state.phase == UpdatePhase.Downloading) {
                TextButton(
                    onClick = updater::cancelDownload,
                    colors = ButtonDefaults.textButtonColors(contentColor = surfaceAccentInk()),
                ) { Text("Cancel download") }
            }
            val busy = state.phase in listOf(UpdatePhase.Checking, UpdatePhase.Preparing, UpdatePhase.Downloading, UpdatePhase.Verifying)
            Button(
                enabled = !busy,
                shape = RoundedCornerShape(999.dp),
                colors = glassPillButtonColors(),
                onClick = {
                    when (state.phase) {
                        UpdatePhase.Available -> updater.download()
                        UpdatePhase.Ready -> scope.launch {
                            updater.installIntent()?.let { intent ->
                                runCatching { context.startActivity(intent) }
                                    .onFailure { updater.failed(Exception("Android couldn't open the installer. Try again.")) }
                            }
                        }
                        else -> updater.check()
                    }
                },
            ) {
                Text(
                    when (state.phase) {
                        UpdatePhase.Available -> "Download update"
                        UpdatePhase.Ready -> "Install update"
                        UpdatePhase.Downloading -> "Downloading…"
                        UpdatePhase.Preparing -> "Starting…"
                        UpdatePhase.Verifying -> "Verifying…"
                        UpdatePhase.Checking -> "Checking…"
                        else -> "Check for updates"
                    },
                    fontWeight = FontWeight.SemiBold,
                )
            }
        }
    }
}
