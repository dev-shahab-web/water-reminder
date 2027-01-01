package com.shahab.waterreminder.wear.surface

import androidx.wear.tiles.*
import androidx.wear.protolayout.LayoutElementBuilders.*
import androidx.wear.protolayout.DimensionBuilders.*
import androidx.wear.protolayout.ColorBuilders.argb
import androidx.wear.protolayout.ModifiersBuilders.*
import androidx.wear.protolayout.ActionBuilders.*
import androidx.wear.protolayout.ResourceBuilders
import androidx.wear.protolayout.TimelineBuilders
import androidx.concurrent.futures.CallbackToFutureAdapter
import com.google.common.util.concurrent.ListenableFuture
import com.shahab.waterreminder.wear.R
import com.shahab.waterreminder.wear.Light
import com.shahab.waterreminder.wear.MainActivity
import com.shahab.waterreminder.wear.Mood
import com.shahab.waterreminder.wear.formatWater
import com.shahab.waterreminder.wear.data.WatchRepository
import com.shahab.waterreminder.wear.protocol.WearPalette
import kotlinx.coroutines.*
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlin.math.roundToInt

/** Raise it whenever a picture changes, or watches keep the old one. */
private const val TILE_PICTURES = "2"

class HydrationTileService : TileService() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    override fun onDestroy() { scope.cancel(); super.onDestroy() }
    override fun onTileRequest(params: RequestBuilders.TileRequest): ListenableFuture<TileBuilders.Tile> =
        CallbackToFutureAdapter.getFuture { result ->
            val job = scope.launch { try { result.set(buildTile()) } catch (error: Exception) { result.setException(error) } }
            result.addCancellationListener({ job.cancel() }, { it.run() })
            "hydration tile"
        }
    private fun buildTile(): TileBuilders.Tile {
        val repository = WatchRepository.get(this)
        repository.reload()
        val state = repository.state.value
        val snapshot = state.snapshot
        val access = repository.hasAccess()
        val palette = snapshot?.palette?.takeIf { access } ?: WearPalette()
        fun tint(hex: String) = argb(android.graphics.Color.parseColor(hex))
        fun text(value: String, size: Float, color: String, bold: Boolean = false) = Text.Builder().setText(value)
            .setFontStyle(FontStyle.Builder().setSize(sp(size)).setColor(tint(color)).setWeight(if (bold) FONT_WEIGHT_BOLD else FONT_WEIGHT_NORMAL).build()).build()
        fun space(height: Float) = Spacer.Builder().setHeight(dp(height)).build()
        val now = System.currentTimeMillis()
        val total = state.total(now)
        val goal = snapshot?.goalMl ?: 0
        val share = if (access && goal > 0) (total.toFloat() / goal).coerceIn(0f, 1f) else 0f
        val launch = LaunchAction.Builder().setAndroidActivity(AndroidActivity.Builder().setPackageName(packageName).setClassName(MainActivity::class.java.name).build()).build()
        val button = Box.Builder().setWidth(dp(132f)).setHeight(dp(48f))
            .setModifiers(Modifiers.Builder().setClickable(Clickable.Builder().setId("open_water").setOnClick(launch).build())
                .setBackground(Background.Builder().setColor(tint(palette.primary)).setCorner(Corner.Builder().setRadius(dp(24f)).build()).build())
                .setSemantics(Semantics.Builder().setContentDescription(getString(if (access) R.string.choose_amount else R.string.open_watch)).build()).build())
            .addContent(text(getString(if (access) R.string.choose_amount else R.string.open_watch), 15f, palette.onPrimary, bold = true)).build()
        fun mochi(mood: Mood) = Image.Builder().setResourceId(mood.name).setWidth(dp(66f)).setHeight(dp(66f)).build()
        fun words(mood: Mood) = Column.Builder().setHorizontalAlignment(HORIZONTAL_ALIGN_CENTER)
            .addContent(mochi(mood))
            .addContent(text(if (snapshot != null && access) formatWater(total, snapshot.unit) else getString(R.string.app_name), if (access) 24f else 19f, palette.onSurface, bold = true))
            .addContent(text(if (snapshot != null && access) getString(R.string.goal_progress, "${(share * 100).roundToInt()}%", formatWater(goal, snapshot.unit)) else getString(R.string.tile_invite), 13f, palette.muted))
            .addContent(space(8f)).addContent(button).build()
        fun ring(part: Float, color: String) = Arc.Builder().setAnchorAngle(degrees(0f)).setAnchorType(ARC_ANCHOR_START)
            .addContent(ArcLine.Builder().setLength(degrees(360f * part)).setThickness(dp(6f)).setColor(tint(color)).build()).build()
        fun content(mood: Mood) = Box.Builder().setWidth(expand()).setHeight(expand())
            .setModifiers(Modifiers.Builder().setPadding(Padding.Builder().setAll(dp(3f)).build()).build())
            .apply { if (access) { addContent(ring(1f, palette.surface)); if (share > 0f) addContent(ring(share, if (snapshot?.themeId == "default") palette.waterTop else palette.primary)) } }
            .addContent(words(mood)).build()
        val zone = ZoneId.of(snapshot?.zone ?: ZoneId.systemDefault().id)
        val midnight = LocalDate.now(zone).plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()
        val boundary = minOf(midnight, snapshot?.accessUntil?.takeIf { it > now } ?: midnight)
        val expired = Box.Builder().setWidth(expand()).setHeight(expand()).addContent(button).build()
        fun entry(from: Long, to: Long, root: LayoutElement) = TimelineBuilders.TimelineEntry.Builder()
            .setValidity(TimelineBuilders.TimeInterval.Builder().setStartMillis(from).setEndMillis(to).build())
            .setLayout(Layout.Builder().setRoot(root).build()).build()
        // Nothing asks for a new tile while the watch rests, so it already knows when Mochi wakes up.
        val here = ZoneId.systemDefault()
        val moments = listOf(now) + Mood.changes(now, boundary, here) + boundary
        val timeline = TimelineBuilders.Timeline.Builder().apply {
            moments.zipWithNext { from, to ->
                val time = Instant.ofEpochMilli(from).atZone(here).toLocalTime()
                addTimelineEntry(entry(from, to, content(if (access) Mood.of(total, goal, time) else Mood.WAVE)))
            }
        }.addTimelineEntry(entry(boundary, Long.MAX_VALUE, expired)).build()
        return TileBuilders.Tile.Builder().setResourcesVersion(TILE_PICTURES).setTileTimeline(timeline).build()
    }
    override fun onTileResourcesRequest(requestParams: RequestBuilders.ResourcesRequest): ListenableFuture<ResourceBuilders.Resources> =
        CallbackToFutureAdapter.getFuture { result -> result.set(ResourceBuilders.Resources.Builder().setVersion(TILE_PICTURES).apply {
            // On the black of a tile Mochi always wears daylight.
            for (mood in Mood.entries) addIdToImageMapping(mood.name, ResourceBuilders.ImageResource.Builder()
                .setAndroidResourceByResId(ResourceBuilders.AndroidImageResourceByResId.Builder().setResourceId(mood.picture(Light.DAY)).build()).build())
        }.build()); "hydration resources" }
}
