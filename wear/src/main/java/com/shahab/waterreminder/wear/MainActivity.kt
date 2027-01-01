package com.shahab.waterreminder.wear

import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.viewModels
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.wear.compose.foundation.lazy.TransformingLazyColumn
import androidx.wear.compose.foundation.BasicSwipeToDismissBox
import androidx.wear.compose.foundation.lazy.rememberTransformingLazyColumnState
import androidx.wear.compose.material3.*
import com.shahab.waterreminder.wear.protocol.*
import java.text.NumberFormat

class MainActivity : ComponentActivity() {
    private val model: WatchViewModel by viewModels()
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { WaterWatch(model) }
    }
    override fun onStart() { super.onStart(); model.visible(true) }
    override fun onStop() { model.visible(false); super.onStop() }
}

fun formatWater(amount: Int, unit: String): String {
    val number = NumberFormat.getNumberInstance().apply { maximumFractionDigits = if (unit == "oz") 1 else 0 }
    return "${number.format(if (unit == "oz") amount / 29.5735 else amount.toDouble())} ${if (unit == "oz") "oz" else "mL"}"
}
private fun color(hex: String) = Color(android.graphics.Color.parseColor(hex))

@Composable private fun WaterWatch(model: WatchViewModel) {
    val state by model.state.collectAsStateWithLifecycle()
    val access by model.access.collectAsStateWithLifecycle()
    val now by model.now.collectAsStateWithLifecycle()
    val message by model.message.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val haptics = LocalHapticFeedback.current
    val snapshot = state.snapshot
    val palette = if (access) snapshot?.palette ?: WearPalette() else WearPalette()
    var more by rememberSaveable { mutableStateOf(false) }
    var cheers by remember { mutableIntStateOf(0) }
    val cheered = remember { mutableIntStateOf(0) }
    // Everything but the river keeps clear of the round edge.
    val row = Modifier.fillMaxWidth().padding(horizontal = 20.dp)
    val list = rememberTransformingLazyColumnState()
    LaunchedEffect(more) { list.scrollToItem(0) }
    val typography = remember(snapshot?.themeId, access) {
        val theme = if (access) snapshot?.themeId else "default"
        val family = when (theme) {
            "jade" -> "WR-Rounded-Regular.ttf"
            "expressive", "violet", "rose" -> "WR-Sans-Regular.ttf"
            else -> null
        }
        val body = family?.let { FontFamily(android.graphics.Typeface.createFromAsset(context.assets, it)) } ?: FontFamily.Default
        val base = Typography(defaultFontFamily = body)
        if (theme == "rose") {
            val display = FontFamily(android.graphics.Typeface.createFromAsset(context.assets, "WR-Serif-Bold.ttf"))
            base.copy(titleMedium = base.titleMedium.copy(fontFamily = display), titleSmall = base.titleSmall.copy(fontFamily = display))
        } else base
    }
    BackHandler(more) { more = false }
    LaunchedEffect(message) {
        message?.let {
            // Mochi cheers for a drink. A message would cover the new amount.
            if (it == R.string.saved) { more = false; list.scrollToItem(0); cheers++ }
            else Toast.makeText(context, it, Toast.LENGTH_SHORT).show()
            if (it == R.string.saved || it == R.string.undone) haptics.performHapticFeedback(HapticFeedbackType.Confirm)
            model.clearMessage()
        }
    }
    MaterialTheme(typography = typography, colorScheme = ColorScheme(
        primary = color(palette.primary), onPrimary = color(palette.onPrimary),
        primaryContainer = color(palette.surface), onPrimaryContainer = color(palette.onSurface),
        surfaceContainer = color(palette.surface), onSurface = color(palette.onSurface),
        onSurfaceVariant = color(palette.muted), background = Color.Black, onBackground = color(palette.onSurface),
    )) {
        BasicSwipeToDismissBox(onDismissed = { if (more) more = false else (context as? android.app.Activity)?.finish() }) { background ->
        if (!background) AppScaffold {
            ScreenScaffold(scrollState = list, contentPadding = PaddingValues(bottom = 34.dp)) { padding ->
                TransformingLazyColumn(state = list, modifier = Modifier.fillMaxSize(), contentPadding = padding,
                    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (snapshot == null || !snapshot.setup || !access) {
                        item {
                            Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                                RiverScene(Mood.WAVE, now, snapshot?.reduceMotion == true)
                                Text(stringResource(if (snapshot == null) R.string.connect_title else R.string.plus_title), modifier = row,
                                    textAlign = TextAlign.Center, style = MaterialTheme.typography.titleMedium)
                                Spacer(Modifier.height(6.dp))
                                Text(stringResource(if (snapshot == null) R.string.connect_body else if (!snapshot.setup) R.string.setup_body else R.string.plus_body),
                                    // The round edge is closer here than at the title.
                                    modifier = Modifier.fillMaxWidth().padding(horizontal = 28.dp), textAlign = TextAlign.Center, style = MaterialTheme.typography.bodySmall)
                            }
                        }
                        item { Button(onClick = model::openPhone, modifier = row) { Text(stringResource(R.string.open_phone)) } }
                        item { FilledTonalButton(onClick = model::refresh, modifier = row) { Text(stringResource(R.string.retry)) } }
                        for (drink in state.drinks.filter { !it.entry.deleted && it.error != "invalid" }.take(3)) item(key = drink.entry.id) {
                            FilledTonalButton(onClick = { model.undo(drink.entry.id) }, modifier = row,
                                icon = { MugIcon(drink.entry.amountMl) }, secondaryLabel = { Text(stringResource(R.string.undo)) }, label = { Text(formatWater(drink.entry.amountMl, snapshot?.unit ?: "ml")) })
                        }
                    } else {
                        if (!more) {
                            item { DayHero(state.total(now), snapshot, now, cheers, cheered, color(if (snapshot.themeId == "default") palette.waterTop else palette.primary)) }
                            // Short and centered, so the round edge of a small watch cannot cut it.
                            item { Button(onClick = { model.add(snapshot.presets.first()) }, contentPadding = PaddingValues(horizontal = 10.dp),
                                modifier = Modifier.width(132.dp).height(48.dp)
                                    .semantics { contentDescription = context.getString(R.string.add_water_label, formatWater(snapshot.presets.first(), snapshot.unit)) }) {
                                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally), Alignment.CenterVertically) {
                                    MugIcon(snapshot.presets.first())
                                    Text(stringResource(R.string.add_amount, formatWater(snapshot.presets.first(), snapshot.unit)), maxLines = 1)
                                }
                            } }
                            item { FilledTonalButton(onClick = { more = true }, modifier = row) { Text(stringResource(R.string.more_amounts)) } }
                        } else {
                            item { Text(stringResource(R.string.choose_amount), style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(top = 38.dp, bottom = 8.dp)) }
                            for (amount in snapshot.presets) item(key = "amount_$amount") {
                                Button(onClick = { model.add(amount); more = false }, icon = { MugIcon(amount) }, modifier = row) {
                                    Text(stringResource(R.string.add_amount, formatWater(amount, snapshot.unit)))
                                }
                            }
                            item { FilledTonalButton(onClick = { more = false }, modifier = row) { Text(stringResource(R.string.back)) } }
                        }
                        item {
                            Text(if (state.pendingCount > 0) stringResource(R.string.sync_pending, state.pendingCount)
                            else stringResource(if (now - state.receivedAt < 120_000) R.string.sync_current else R.string.sync_cached),
                                style = MaterialTheme.typography.bodySmall, textAlign = TextAlign.Center,
                                color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(vertical = 6.dp))
                        }
                        if (state.drinks.any { it.error != null }) item { Text(stringResource(R.string.sync_error), modifier = row, textAlign = TextAlign.Center, style = MaterialTheme.typography.bodySmall) }
                        item { Text(stringResource(R.string.recent), style = MaterialTheme.typography.titleSmall, modifier = Modifier.padding(top = 8.dp, bottom = 4.dp)) }
                        val recent = state.drinks.filter { !it.entry.deleted && it.error != "invalid" }.take(3)
                        if (recent.isEmpty()) item { Text(stringResource(R.string.no_recent), modifier = row, style = MaterialTheme.typography.bodySmall, textAlign = TextAlign.Center) }
                        for (drink in recent) item(key = drink.entry.id) {
                            FilledTonalButton(onClick = { model.undo(drink.entry.id) }, modifier = row,
                                icon = { MugIcon(drink.entry.amountMl) }, secondaryLabel = { Text(stringResource(R.string.undo)) }, label = { Text(formatWater(drink.entry.amountMl, snapshot.unit)) })
                        }
                        item { TextButton(onClick = model::refresh, modifier = row) { Text(stringResource(R.string.retry)) } }
                    }
                }
            }
        }
        }
    }
}
