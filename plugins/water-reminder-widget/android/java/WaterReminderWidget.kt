package __PACKAGE__.widgets

import __PACKAGE__.MainActivity
import __PACKAGE__.R
import __PACKAGE__.premium.PremiumAccessStore
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.net.Uri
import android.os.Build
import android.util.Log
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.emptyPreferences
import androidx.datastore.preferences.core.mutablePreferencesOf
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.LocalContext
import androidx.glance.LocalSize
import androidx.glance.action.actionParametersOf
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.LinearProgressIndicator
import androidx.glance.appwidget.SizeMode
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.appWidgetBackground
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.provideContent
import androidx.glance.appwidget.state.updateAppWidgetState
import androidx.glance.appwidget.updateAll
import androidx.glance.background
import androidx.glance.currentState
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.ContentScale
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.semantics.contentDescription
import androidx.glance.semantics.semantics
import androidx.glance.state.GlanceStateDefinition
import androidx.glance.state.PreferencesGlanceStateDefinition
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextAlign
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import java.time.LocalTime
import kotlin.math.roundToInt
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

private const val GLANCE_MAX_CONTAINER_CHILDREN = 10
private const val WIDGET_LOG_TAG = "WaterReminderWidget"

class WaterReminderWidget : GlanceAppWidget(errorUiLayout = R.layout.water_reminder_widget_error) {
  override val stateDefinition: GlanceStateDefinition<*> = PreferencesGlanceStateDefinition

  // The river and Mochi are fitted to the real size, not to a list of sizes.
  override val sizeMode: SizeMode = SizeMode.Exact

  override suspend fun provideGlance(context: Context, id: androidx.glance.GlanceId) {
    val initialState = WidgetHydrationWriter.refreshSnapshot(context)
    provideContent {
      val preferences = currentState<Preferences>()
      val stateJson = preferences[WidgetStateStore.glanceStateKey]
      val storedState = WidgetStateStore.parse(stateJson)
      val state = if ((initialState?.updatedAt ?: 0) > (storedState?.updatedAt ?: 0)) initialState else storedState
      WidgetContent(context = context, state = state)
    }
  }

  companion object {
    private val refreshMutex = Mutex()

    suspend fun syncStateAndUpdate(context: Context, source: String) = refreshMutex.withLock {
      WidgetHydrationWriter.refreshSnapshot(context)
      val stateJson = WidgetStateStore.readJson(context)
      val state = WidgetStateStore.parse(stateJson)
      val glanceIds = GlanceAppWidgetManager(context).getGlanceIds(WaterReminderWidget::class.java)

      glanceIds.forEach { glanceId ->
        updateAppWidgetState(context, PreferencesGlanceStateDefinition, glanceId) {
          if (stateJson == null) {
            emptyPreferences()
          } else {
            mutablePreferencesOf(WidgetStateStore.glanceStateKey to stateJson)
          }
        }
      }

      Log.d(
        WIDGET_LOG_TAG,
        "Glance state updated source=$source widgetCount=${glanceIds.size} consumedMl=${state?.consumedMl} updatedAt=${state?.updatedAt}"
      )
      WaterReminderWidget().updateAll(context)
      Log.d(WIDGET_LOG_TAG, "Glance updateAll completed or queued source=$source")
    }
  }
}

@Composable
private fun WidgetContent(context: Context, state: WidgetState?) {
  val premium = PremiumAccessStore.isActive(context)
  val ready = state != null && state.onboardingCompleted && state.goalMl > 0
  val now = LocalTime.now()
  val look = widgetLook(context, state, now)
  val mood = if (ready && premium) widgetMood(state, now) else WidgetMood.WAVE
  val size = LocalSize.current
  // Someone who has not set up the app yet meets Mochi first, not the Plus page.
  val open = if (premium || !ready) Intent(context, MainActivity::class.java)
  else Intent(context, MainActivity::class.java).setAction(Intent.ACTION_VIEW).setData(Uri.parse("waterreminder://paywall"))
  Box(
    modifier = GlanceModifier.fillMaxSize().appWidgetBackground()
      .background(ImageProvider(look.page)).widgetCorners()
      .clickable(actionStartActivity(open))
  ) {
    when {
      state == null || !ready ->
        InvitationContent(look, size, "Hi, I’m Mochi!", "Tap to get started")
      !premium ->
        InvitationContent(look, size, "Mochi on your home screen", "Unlock with Plus")
      size.width >= wideFrom && size.height < stackedFrom -> WideContent(state, look, mood, size)
      size.width >= wideFrom -> LargeContent(state, look, mood, size)
      else -> SmallContent(state, look, mood, size)
    }
  }
}

private val wideFrom = 250.dp
private val stackedFrom = 270.dp

/** Mochi sits on the river bank. The grass runs out over the page below. */
@Composable
private fun Scene(look: WidgetLook, mood: WidgetMood, mochi: Dp, wide: Boolean, modifier: GlanceModifier, bubble: String? = null) {
  // Two thirds down, the bank is solid ground: that is where the river ends.
  val grass = if (wide) 60.dp else 36.dp
  Box(modifier = modifier) {
    Column(modifier = GlanceModifier.fillMaxSize()) {
      Picture(look.river, GlanceModifier.fillMaxWidth().defaultWeight(), ContentScale.Crop)
      Spacer(GlanceModifier.height(grass / 3))
    }
    Box(
      modifier = GlanceModifier.fillMaxSize().padding(start = if (wide) 6.dp else 0.dp, bottom = grass * 0.46f),
      contentAlignment = if (wide) Alignment.BottomStart else Alignment.BottomCenter
    ) {
      Picture(mood.picture(look.night), GlanceModifier.size(mochi))
    }
    if (bubble != null) {
      Box(
        modifier = GlanceModifier.fillMaxSize().padding(start = mochi + 4.dp, end = 14.dp, bottom = grass),
        contentAlignment = Alignment.CenterEnd
      ) {
        Box(
          modifier = GlanceModifier.background(ImageProvider(R.drawable.widget_bubble)).padding(horizontal = 14.dp, vertical = 9.dp)
        ) {
          Label(bubble, 13f, ColorProvider(ink), maxLines = 2)
        }
      }
    }
    Bank(if (wide) look.wideBank else look.smallBank, grass, wide)
  }
}

@Composable
private fun Bank(resource: Int, height: Dp, wide: Boolean) {
  // On a tablet the grass repeats instead of stretching.
  val pieces = if (wide) (LocalSize.current.width / 350.dp).roundToInt().coerceIn(1, 4) else 1
  Box(modifier = GlanceModifier.fillMaxSize(), contentAlignment = Alignment.BottomStart) {
    Row(modifier = GlanceModifier.fillMaxWidth().height(height)) {
      repeat(pieces) {
        Picture(resource, GlanceModifier.defaultWeight().height(height), ContentScale.FillBounds)
      }
    }
  }
}

@Composable
private fun SmallContent(state: WidgetState, look: WidgetLook, mood: WidgetMood, size: DpSize) {
  val roomy = size.height >= 210.dp
  val narrow = size.width < 150.dp
  val below = if (roomy) 118.dp else 50.dp
  Column(modifier = GlanceModifier.fillMaxSize()) {
    Scene(look, mood, mochiSize(size.height - below, size.width, small = true), wide = false, modifier = GlanceModifier.fillMaxWidth().defaultWeight())
    Column(modifier = GlanceModifier.fillMaxWidth().height(below).padding(start = 14.dp, end = 12.dp, bottom = 12.dp), verticalAlignment = Alignment.Bottom) {
      if (roomy) {
        AmountRow(state, look, 24f, goal = false)
        Spacer(GlanceModifier.height(5.dp))
        ProgressBar(state, look, 9.dp)
        Spacer(GlanceModifier.height(9.dp))
        MugPill(state.quickAddAmountsMl.first(), state, look, GlanceModifier.fillMaxWidth(), main = true)
      } else {
        Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
          Column(modifier = GlanceModifier.defaultWeight()) {
            Label(formatAmount(state.consumedMl, state.measurementUnit), if (narrow) 15f else 18f, look.ink)
            Spacer(GlanceModifier.height(2.dp))
            ProgressBar(state, look, 7.dp)
          }
          Spacer(GlanceModifier.width(8.dp))
          AddButton(state.quickAddAmountsMl.first(), state, look, narrow)
        }
      }
    }
  }
}

@Composable
private fun WideContent(state: WidgetState, look: WidgetLook, mood: WidgetMood, size: DpSize) {
  val short = size.height < 150.dp
  val tall = size.height >= 190.dp
  val mochi = mochiSize(size.height, size.width, small = false)
  Box(modifier = GlanceModifier.fillMaxSize()) {
    Picture(look.river, GlanceModifier.fillMaxSize(), ContentScale.Crop)
    Box(modifier = GlanceModifier.fillMaxSize().padding(bottom = 17.dp), contentAlignment = Alignment.BottomStart) {
      Picture(mood.picture(look.night), GlanceModifier.size(mochi))
    }
    Bank(look.edgeBank, 37.dp, wide = true)
    Row(modifier = GlanceModifier.fillMaxSize().padding(start = mochi - 2.dp, top = 10.dp, end = 10.dp, bottom = 10.dp)) {
      Column(
        modifier = GlanceModifier.fillMaxSize().background(ImageProvider(look.panel))
          .padding(horizontal = 13.dp, vertical = if (short) 7.dp else 10.dp),
        verticalAlignment = Alignment.CenterVertically
      ) {
        AmountRow(state, look, if (short) 20f else 23f, goal = !short, percent = short)
        Spacer(GlanceModifier.height(if (short) 4.dp else 5.dp))
        ProgressBar(state, look, 9.dp)
        if (!short) {
          Spacer(GlanceModifier.height(3.dp))
          Row(modifier = GlanceModifier.fillMaxWidth()) {
            Label(remaining(state), 12f, look.muted, GlanceModifier.defaultWeight(), bold = false)
            Label(percentText(state), 12f, look.ink)
          }
        }
        Spacer(GlanceModifier.height(if (short) 6.dp else 8.dp))
        val amounts = state.quickAddAmountsMl.take(if (size.width >= 420.dp) 3 else 2)
        QuickAddRow(amounts) { amount, index, modifier ->
          if (tall) MugCard(amount, state, look, modifier, 70.dp)
          else MugPill(amount, state, look, modifier, main = index == 0, height = if (short) 40.dp else 44.dp)
        }
      }
    }
  }
}

@Composable
private fun LargeContent(state: WidgetState, look: WidgetLook, mood: WidgetMood, size: DpSize) {
  val below = 156.dp
  Column(modifier = GlanceModifier.fillMaxSize()) {
    Scene(
      look, mood, mochiSize(size.height - below, size.width, small = false),
      wide = true, modifier = GlanceModifier.fillMaxWidth().defaultWeight(), bubble = mood.words(state)
    )
    Column(modifier = GlanceModifier.fillMaxWidth().height(below).padding(start = 18.dp, end = 18.dp, bottom = 14.dp), verticalAlignment = Alignment.Bottom) {
      AmountRow(state, look, 28f)
      Spacer(GlanceModifier.height(5.dp))
      ProgressBar(state, look, 11.dp)
      Spacer(GlanceModifier.height(10.dp))
      QuickAddRow(state.quickAddAmountsMl.take(3)) { amount, _, modifier -> MugCard(amount, state, look, modifier, 72.dp) }
    }
  }
}

/** Before the first glass, or without Plus. */
@Composable
private fun InvitationContent(look: WidgetLook, size: DpSize, title: String, action: String) {
  val wide = size.width >= wideFrom
  val below = if (wide) 48.dp else 58.dp
  Column(modifier = GlanceModifier.fillMaxSize()) {
    Scene(look, WidgetMood.WAVE, mochiSize(size.height - below, size.width, small = !wide), wide, GlanceModifier.fillMaxWidth().defaultWeight())
    Column(modifier = GlanceModifier.fillMaxWidth().height(below).padding(horizontal = 14.dp), horizontalAlignment = Alignment.CenterHorizontally) {
      Label(title, if (wide) 16f else 13f, look.ink, maxLines = if (wide) 1 else 2, centered = true)
      Label(action, 12f, look.accent, centered = true)
    }
  }
}

/** As large as the scene allows, without covering the words beside it. */
private fun mochiSize(height: Dp, width: Dp, small: Boolean): Dp {
  val room = height - if (small) 14.dp else 22.dp
  return minOf(room, width * if (small) 0.74f else 0.46f, 184.dp).coerceAtLeast(44.dp)
}

@Composable
private fun AmountRow(state: WidgetState, look: WidgetLook, size: Float, goal: Boolean = true, percent: Boolean = true) {
  Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom) {
    Label(formatAmount(state.consumedMl, state.measurementUnit), size, look.ink)
    Label(
      if (goal) " / ${formatAmount(state.goalMl, state.measurementUnit)}" else "",
      13f, look.muted, GlanceModifier.defaultWeight().padding(bottom = 3.dp)
    )
    if (percent) Label(percentText(state), 13f, look.ink, GlanceModifier.padding(bottom = 3.dp))
  }
}

@Composable
private fun ProgressBar(state: WidgetState, look: WidgetLook, height: Dp) {
  LinearProgressIndicator(
    progress = state.completionPercentage.coerceIn(0, 100) / 100f,
    modifier = GlanceModifier.fillMaxWidth().height(height).cornerRadius(height / 2),
    color = ColorProvider(Color(0xFF5098AA)),
    backgroundColor = look.track
  )
}

@Composable
private fun QuickAddRow(amounts: List<Int>, button: @Composable (Int, Int, GlanceModifier) -> Unit) {
  requireGlanceContainerChildren("QuickAddRow", amounts.size * 2 - 1)
  Row(modifier = GlanceModifier.fillMaxWidth()) {
    amounts.forEachIndexed { index, amount ->
      if (index > 0) Spacer(GlanceModifier.width(8.dp))
      button(amount, index, GlanceModifier.defaultWeight())
    }
  }
}

/** The mug standing on a card, as on Today. */
@Composable
private fun MugCard(amountMl: Int, state: WidgetState, look: WidgetLook, modifier: GlanceModifier, height: Dp) {
  Column(
    modifier = modifier.height(height).background(ImageProvider(look.card)).padding(bottom = 7.dp).quickAdd(amountMl, state),
    horizontalAlignment = Alignment.CenterHorizontally, verticalAlignment = Alignment.Bottom
  ) {
    Mug(amountMl, 0.42f)
    Spacer(GlanceModifier.height(3.dp))
    Label("+${formatAmount(amountMl, state.measurementUnit)}", 12f, look.ink)
  }
}

@Composable
private fun MugPill(amountMl: Int, state: WidgetState, look: WidgetLook, modifier: GlanceModifier, main: Boolean, height: Dp = 44.dp) {
  Row(
    modifier = modifier.height(height).background(ImageProvider(if (main) look.button else look.softButton)).quickAdd(amountMl, state),
    horizontalAlignment = Alignment.CenterHorizontally, verticalAlignment = Alignment.CenterVertically
  ) {
    Mug(amountMl, 0.34f)
    Spacer(GlanceModifier.width(5.dp))
    Label("+${shortAmount(amountMl, state.measurementUnit)}", 13f, if (main) look.onButton else look.ink)
  }
}

@Composable
private fun AddButton(amountMl: Int, state: WidgetState, look: WidgetLook, narrow: Boolean) {
  Box(
    modifier = GlanceModifier.width(if (narrow) 38.dp else 60.dp).height(38.dp)
      .background(ImageProvider(look.button)).quickAdd(amountMl, state),
    contentAlignment = Alignment.Center
  ) {
    Label(if (narrow) "+" else "+${shortAmount(amountMl, state.measurementUnit)}", if (narrow) 18f else 13f, look.onButton)
  }
}

private fun GlanceModifier.quickAdd(amountMl: Int, state: WidgetState) = this
  .semantics { contentDescription = "Add ${formatAmount(amountMl, state.measurementUnit)} of water" }
  .clickable(actionRunCallback<WidgetQuickAddAction>(
    actionParametersOf(
      WidgetActionKeys.amount to amountMl,
      WidgetActionKeys.actionNonce to state.actionNonce
    )
  ))

private data class MugPicture(val upToMl: Int, val resource: Int, val width: Float, val height: Float)

// The same cups as in the app: src/shared/components/mug-shape.ts
private val mugs = listOf(
  MugPicture(300, R.drawable.widget_mug_cup, 62f, 59f),
  MugPicture(600, R.drawable.widget_mug_mug, 95f, 73f),
  MugPicture(900, R.drawable.widget_mug_big, 111f, 85f),
  MugPicture(Int.MAX_VALUE, R.drawable.widget_mug_jug, 119f, 94f)
)

@Composable
private fun Mug(amountMl: Int, scale: Float) {
  val mug = mugs.first { amountMl <= it.upToMl }
  Picture(mug.resource, GlanceModifier.width((mug.width * scale).dp).height((mug.height * scale).dp))
}

@Composable
private fun Picture(resource: Int, modifier: GlanceModifier, scale: ContentScale = ContentScale.Fit) {
  Image(provider = ImageProvider(resource), contentDescription = null, contentScale = scale, modifier = modifier)
}

@Composable
private fun Label(
  text: String, size: Float, color: ColorProvider, modifier: GlanceModifier = GlanceModifier,
  bold: Boolean = true, centered: Boolean = false, maxLines: Int = 1
) {
  // Very large phone text would push the buttons out of a widget, so it grows up to a fifth.
  val fontScale = LocalContext.current.resources.configuration.fontScale
  Text(
    text = text, maxLines = maxLines, modifier = modifier,
    style = TextStyle(
      color = color, fontSize = (size * fontScale.coerceAtMost(1.2f) / fontScale).sp,
      fontWeight = if (bold) FontWeight.Bold else FontWeight.Medium,
      textAlign = if (centered) TextAlign.Center else TextAlign.Start
    )
  )
}

private fun GlanceModifier.widgetCorners() =
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) cornerRadius(android.R.dimen.system_app_widget_background_radius) else this

private fun requireGlanceContainerChildren(name: String, childCount: Int) {
  require(childCount <= GLANCE_MAX_CONTAINER_CHILDREN) {
    "$name has $childCount direct children; Glance containers support at most $GLANCE_MAX_CONTAINER_CHILDREN."
  }
}

// The app stops at 100% as well.
private fun percentText(state: WidgetState) = "${state.completionPercentage.coerceIn(0, 100)}%"

private fun remaining(state: WidgetState) =
  if (state.goalCompleted) "Goal reached!" else "${formatAmount(state.remainingMl, state.measurementUnit)} to go"

private fun formatAmount(amountMl: Int, unit: String): String {
  if (unit != "oz" && amountMl >= 10_000) return "${decimals(amountMl / 1000.0)} L"
  return "${shortAmount(amountMl, unit)} ${if (unit == "oz") "oz" else "ml"}"
}

private fun shortAmount(amountMl: Int, unit: String): String {
  if (unit != "oz") return amountMl.toString()
  val ounces = amountMl / 29.5735
  return if (ounces >= 10) ounces.roundToInt().toString() else decimals(ounces)
}

private fun decimals(value: Double) = String.format("%.1f", value).removeSuffix(".0").removeSuffix(",0")

private enum class WidgetMood(private val day: Int, private val dark: Int) {
  HELLO(R.drawable.widget_mochi_hello_day, R.drawable.widget_mochi_hello_night),
  JOY(R.drawable.widget_mochi_joy_day, R.drawable.widget_mochi_joy_night),
  SLEEP(R.drawable.widget_mochi_sleep_day, R.drawable.widget_mochi_sleep_night),
  WAVE(R.drawable.widget_mochi_wave_day, R.drawable.widget_mochi_wave_night);

  fun picture(night: Boolean) = if (night) dark else day

  fun words(state: WidgetState) = when {
    this == JOY -> "We did it!"
    this == SLEEP -> "Zzz…"
    this == WAVE -> "First sip together?"
    state.completionPercentage >= 75 -> "Almost there!"
    state.completionPercentage >= 50 -> "Halfway already!"
    else -> "Nice sip! Let’s keep going."
  }
}

private fun widgetMood(state: WidgetState, now: LocalTime) = when {
  state.goalCompleted -> WidgetMood.JOY
  now.hour >= 22 || now.hour < 5 -> WidgetMood.SLEEP
  state.consumedMl == 0 -> WidgetMood.WAVE
  else -> WidgetMood.HELLO
}

private val ink = Color(0xFF233F2D)

private data class WidgetLook(
  val night: Boolean,
  val river: Int,
  val wideBank: Int,
  val smallBank: Int,
  val edgeBank: Int,
  val page: Int,
  val panel: Int,
  val card: Int,
  val button: Int,
  val softButton: Int,
  val ink: ColorProvider,
  val muted: ColorProvider,
  val accent: ColorProvider,
  val onButton: ColorProvider,
  val track: ColorProvider
)

private fun widgetLook(context: Context, state: WidgetState?, now: LocalTime): WidgetLook {
  val dark = when (state?.themePreference) {
    "dark" -> true
    "light" -> false
    else -> context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
  }
  // The strongest light of the hour in the app's river: src/modules/hydration/components/mochi-sky.ts
  val hour = now.hour + now.minute / 60f
  val night = hour >= 19.3f || hour < 5.4f
  val dusk = !night && (hour < 7.5f || hour >= 16.95f)
  return WidgetLook(
    night = night,
    river = if (night) R.drawable.widget_river_night else if (dusk) R.drawable.widget_river_dusk else R.drawable.widget_river_day,
    wideBank = if (night) R.drawable.widget_bank_wide_night else if (dusk) R.drawable.widget_bank_wide_dusk else R.drawable.widget_bank_wide_day,
    smallBank = if (night) R.drawable.widget_bank_small_night else if (dusk) R.drawable.widget_bank_small_dusk else R.drawable.widget_bank_small_day,
    edgeBank = if (night) R.drawable.widget_bank_edge_night else if (dusk) R.drawable.widget_bank_edge_dusk else R.drawable.widget_bank_edge_day,
    page = if (dark) R.drawable.widget_page_dark else R.drawable.widget_page_light,
    panel = if (dark) R.drawable.widget_panel_dark else R.drawable.widget_panel_light,
    card = if (dark) R.drawable.widget_card_dark else R.drawable.widget_card_light,
    button = if (dark) R.drawable.widget_button_dark else R.drawable.widget_button_light,
    softButton = if (dark) R.drawable.widget_soft_button_dark else R.drawable.widget_soft_button_light,
    // The colors of src/modules/hydration/components/mochi-theme.tsx
    ink = ColorProvider(if (dark) Color(0xFFFFF0CD) else ink),
    muted = ColorProvider(if (dark) Color(0xFFDFCFAE) else Color(0xFF685640)),
    accent = ColorProvider(if (dark) Color(0xFFC1DC9A) else Color(0xFF315C3A)),
    onButton = ColorProvider(if (dark) Color(0xFF1F3322) else Color(0xFFFFFAF0)),
    track = ColorProvider(if (dark) Color(0xFF374939) else Color(0xFFF1DFBD))
  )
}
