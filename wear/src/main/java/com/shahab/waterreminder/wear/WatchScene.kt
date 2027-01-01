package com.shahab.waterreminder.wear

import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.wear.compose.material3.*
import com.shahab.waterreminder.wear.protocol.WearSnapshot
import java.time.Instant
import java.time.LocalTime
import java.time.ZoneId
import kotlinx.coroutines.delay

/** What Mochi is doing. The tile uses the same pictures. */
enum class Mood(private val day: Int, private val dark: Int) {
    HELLO(R.drawable.watch_mochi_hello_day, R.drawable.watch_mochi_hello_night),
    JOY(R.drawable.watch_mochi_joy_day, R.drawable.watch_mochi_joy_night),
    SLEEP(R.drawable.watch_mochi_sleep_day, R.drawable.watch_mochi_sleep_night),
    WAVE(R.drawable.watch_mochi_wave_day, R.drawable.watch_mochi_wave_night);
    fun picture(light: Light) = if (light == Light.NIGHT) dark else day

    companion object {
        private const val WAKES = 5
        private const val SLEEPS = 22

        fun of(total: Int, goal: Int, time: LocalTime) = when {
            goal in 1..total -> JOY
            time.hour >= SLEEPS || time.hour < WAKES -> SLEEP
            total == 0 -> WAVE
            else -> HELLO
        }

        /** The moments between `from` and `to` when Mochi wakes up or falls asleep. */
        fun changes(from: Long, to: Long, zone: ZoneId): List<Long> {
            val first = Instant.ofEpochMilli(from).atZone(zone).toLocalDate()
            val last = Instant.ofEpochMilli(to).atZone(zone).toLocalDate()
            return generateSequence(first) { it.plusDays(1) }.takeWhile { it <= last }
                .flatMap { day -> sequenceOf(WAKES, SLEEPS).map { day.atTime(it, 0).atZone(zone).toInstant().toEpochMilli() } }
                .filter { it > from && it < to }.toList()
        }
    }
}

/** The strongest light of the hour in the phone's river: src/modules/hydration/components/mochi-sky.ts */
enum class Light(val river: Int, val bank: Int) {
    DAY(R.drawable.watch_river_day, R.drawable.watch_bank_day),
    DUSK(R.drawable.watch_river_dusk, R.drawable.watch_bank_dusk),
    NIGHT(R.drawable.watch_river_night, R.drawable.watch_bank_night);

    companion object {
        fun of(time: LocalTime): Light {
            val hour = time.hour + time.minute / 60f
            return if (hour >= 19.3f || hour < 5.4f) NIGHT else if (hour < 7.5f || hour >= 16.95f) DUSK else DAY
        }
    }
}

fun mugPicture(amountMl: Int) = when {
    amountMl <= 300 -> R.drawable.watch_mug_cup
    amountMl <= 600 -> R.drawable.watch_mug_mug
    amountMl <= 900 -> R.drawable.watch_mug_big
    else -> R.drawable.watch_mug_jug
}

@Composable fun MugIcon(amountMl: Int) = Image(painterResource(mugPicture(amountMl)), contentDescription = null, modifier = Modifier.size(30.dp))

/**
 * Mochi on the river bank, from edge to edge. The grass runs out into the black of the watch.
 * Mochi moves when something happens and is still otherwise, so an open screen costs no battery.
 */
@Composable fun RiverScene(mood: Mood, now: Long, reduceMotion: Boolean, cheers: Int = 0, cheered: MutableIntState? = null) {
    val light = Light.of(Instant.ofEpochMilli(now).atZone(ZoneId.systemDefault()).toLocalTime())
    // The amount and the first button stay on the first screen, also on the smallest watch.
    val screen = LocalConfiguration.current.screenHeightDp
    val height = (screen * if (screen < 210) 0.42f else 0.47f).dp
    val hop = remember { Animatable(0f) }
    var shown by remember { mutableStateOf(if (reduceMotion || mood != Mood.HELLO) mood else Mood.WAVE) }
    LaunchedEffect(mood, cheers) {
        if (reduceMotion) { shown = mood; return@LaunchedEffect }
        // Once for each drink, not again when the scene scrolls back into view.
        if (cheered != null && cheers > cheered.intValue) {
            cheered.intValue = cheers
            shown = Mood.JOY
            repeat(2) {
                hop.animateTo(1f, tween(190, easing = FastOutSlowInEasing))
                hop.animateTo(0f, spring(dampingRatio = 0.55f, stiffness = 420f))
            }
        }
        delay(1600)
        shown = mood
    }
    Box(Modifier.fillMaxWidth().height(height)) {
        Image(painterResource(light.river), contentDescription = null, contentScale = ContentScale.Crop,
            modifier = Modifier.fillMaxSize().padding(bottom = 12.dp))
        Crossfade(shown, Modifier.align(Alignment.BottomCenter).padding(bottom = 11.dp), tween(if (reduceMotion) 0 else 180), label = "mochi") {
            Image(painterResource(it.picture(light)), contentDescription = null, modifier = Modifier.size(height * 0.76f).graphicsLayer {
                transformOrigin = TransformOrigin(0.5f, 1f)
                translationY = -hop.value * 9.dp.toPx()
                scaleY = 1f + hop.value * 0.05f
            })
        }
        Image(painterResource(light.bank), contentDescription = null, contentScale = ContentScale.FillBounds,
            modifier = Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(36.dp))
    }
}

/** The day so far: Mochi, the amount and the way to the goal. */
@Composable fun DayHero(total: Int, snapshot: WearSnapshot, now: Long, cheers: Int, cheered: MutableIntState, water: Color) {
    val target = if (snapshot.goalMl > 0) (total.toFloat() / snapshot.goalMl).coerceIn(0f, 1f) else 0f
    val progress by animateFloatAsState(target, tween(if (snapshot.reduceMotion) 0 else 650), label = "water_fill")
    val description = stringResource(R.string.progress_accessibility, formatWater(total, snapshot.unit), formatWater(snapshot.goalMl, snapshot.unit))
    val mood = Mood.of(total, snapshot.goalMl, Instant.ofEpochMilli(now).atZone(ZoneId.systemDefault()).toLocalTime())
    Column(Modifier.fillMaxWidth().semantics(mergeDescendants = true) { contentDescription = description; liveRegion = LiveRegionMode.Polite; progressBarRangeInfo = ProgressBarRangeInfo(target, 0f..1f) },
        horizontalAlignment = Alignment.CenterHorizontally) {
        RiverScene(mood, now, snapshot.reduceMotion, cheers, cheered)
        Column(Modifier.clearAndSetSemantics {}, horizontalAlignment = Alignment.CenterHorizontally) {
            Text(formatWater(total, snapshot.unit), fontSize = 22.sp, lineHeight = 25.sp, fontWeight = FontWeight.Bold, maxLines = 1)
            Box(Modifier.padding(vertical = 3.dp).width(112.dp).height(7.dp).clip(CircleShape).background(MaterialTheme.colorScheme.surfaceContainer)) {
                Box(Modifier.fillMaxHeight().fillMaxWidth(progress).clip(CircleShape).background(water))
            }
            Text(if (total >= snapshot.goalMl) stringResource(R.string.goal_done) else stringResource(R.string.remaining, formatWater(snapshot.goalMl - total, snapshot.unit)),
                fontSize = 12.sp, lineHeight = 15.sp, maxLines = 1, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}
