package app.august.nativejournal.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.august.nativejournal.JournalUiState
import app.august.nativejournal.data.PUBLIC_JOURNAL

@Composable
fun WelcomeScreen(
    state: JournalUiState,
    addressChanged: () -> Unit,
    checkConnection: (String) -> Unit,
    signIn: (String) -> Unit,
    preview: () -> Unit,
) {
    val saved = state.device.connection?.server ?: PUBLIC_JOURNAL
    var custom by rememberSaveable { mutableStateOf(saved != PUBLIC_JOURNAL) }
    var address by rememberSaveable { mutableStateOf(saved) }
    val blocked = state.busy || state.checkingConnection
    val dark = LocalAugustDark.current
    Column(
        Modifier
            .fillMaxSize()
            .safeDrawingPadding()
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            AugustCrestMark(Modifier.size(28.dp), tint = surfacePrimaryInk())
            Text("August", style = MaterialTheme.typography.titleLarge, color = surfacePrimaryInk())
        }
        GlassCard(Modifier.fillMaxWidth()) {
            Column(
                Modifier.fillMaxWidth().padding(28.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                Box(
                    Modifier
                        .size(96.dp)
                        .clip(CircleShape)
                        .background(
                            Brush.radialGradient(
                                listOf(
                                    Color.White.copy(alpha = if (dark) 0.20f else 0.34f),
                                    Color.White.copy(alpha = if (dark) 0.08f else 0.14f),
                                )
                            ),
                            CircleShape,
                        )
                        .border(BorderStroke(1.dp, Color.White.copy(alpha = 0.55f)), CircleShape),
                    contentAlignment = Alignment.Center,
                ) {
                    AugustCrestMark(Modifier.size(40.dp), tint = MaterialTheme.colorScheme.primary)
                }
                Text(
                    "Your words.\nYour little world.",
                    style = MaterialTheme.typography.displaySmall.copy(fontWeight = FontWeight.Light),
                    color = surfacePrimaryInk(),
                    textAlign = TextAlign.Center,
                )
                Text(
                    "A quiet place for your thoughts, and a little clarity for what comes next.",
                    style = MaterialTheme.typography.bodyLarge,
                    color = surfaceSecondaryInk(),
                    textAlign = TextAlign.Center,
                )
            }
        }
        if (custom) {
            OutlinedTextField(
                address,
                { address = it; addressChanged() },
                label = { Text("Server address") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                singleLine = true,
                enabled = !blocked,
                shape = RoundedCornerShape(18.dp),
                colors = GlassFieldColors(),
                modifier = Modifier.fillMaxWidth(),
            )
            TextButton(
                onClick = { checkConnection(address) },
                enabled = address.isNotBlank() && !blocked,
                colors = ButtonDefaults.textButtonColors(contentColor = surfacePrimaryInk()),
            ) {
                Text(if (state.checkingConnection) "Checking…" else "Check connection")
            }
            state.connectionMessage?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = surfacePrimaryInk()) }
        }
        Button(
            onClick = { signIn(if (custom) address else PUBLIC_JOURNAL) },
            enabled = !blocked && (!custom || address.isNotBlank()),
            shape = RoundedCornerShape(999.dp),
            colors = glassPillButtonColors(),
            modifier = Modifier.fillMaxWidth().height(54.dp),
        ) {
            if (state.busy) {
                CircularProgressIndicator(Modifier.size(18.dp), color = GlassInkDark, strokeWidth = 2.dp)
                Spacer(Modifier.width(10.dp))
            }
            Text(if (state.busy) "Opening Google…" else "Continue with Google", fontWeight = FontWeight.SemiBold)
        }
        state.connectionError?.let {
            Text(it, color = Color(0xFFFFC2CD), style = MaterialTheme.typography.bodyMedium)
        }
        FilledTonalButton(
            onClick = preview,
            shape = RoundedCornerShape(999.dp),
            colors = glassTonalButtonColors(),
            modifier = Modifier.align(Alignment.CenterHorizontally),
        ) { Text("Explore a sample journal") }
        TextButton(
            onClick = { custom = !custom; addressChanged() },
            enabled = !blocked,
            colors = ButtonDefaults.textButtonColors(contentColor = surfacePrimaryInk().copy(alpha = 0.88f)),
            modifier = Modifier.align(Alignment.CenterHorizontally),
        ) {
            Text(if (custom) "Use the public journal" else "Use a different server")
        }
        AppUpdateCard()
    }
}
