package __PACKAGE__.notifications

import android.app.Notification
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.drawable.Icon
import android.os.Build
import android.view.View
import android.widget.RemoteViews
import androidx.annotation.RequiresApi
import __PACKAGE__.R
import java.text.NumberFormat
import java.util.Locale
import kotlin.math.roundToInt

/** How Mochi and the river look at that moment. */
enum class MochiMood(val portrait: Int, val scene: Int) {
  DAY(R.drawable.notification_mochi_day, R.drawable.notification_scene_day),
  DUSK(R.drawable.notification_mochi_dusk, R.drawable.notification_scene_dusk),
  NIGHT(R.drawable.notification_mochi_night, R.drawable.notification_scene_night),
  SNOOZED(R.drawable.notification_mochi_snoozed, R.drawable.notification_scene_snoozed),
  JOY(R.drawable.notification_mochi_joy, R.drawable.notification_scene_joy);

  companion object {
    fun at(hour: Int): MochiMood = when (hour) {
      in 6..16 -> DAY
      in 17..19 -> DUSK
      else -> NIGHT
    }
  }
}

/** Today's water at the moment the reminder arrives, not when it was scheduled. */
data class MochiProgress(val consumedMl: Int, val goalMl: Int, val unit: String) {
  val share: Float = if (goalMl <= 0) 0f else (consumedMl.toFloat() / goalMl).coerceIn(0f, 1f)
  val reached: Boolean = goalMl in 1..consumedMl
  val label: String = if (unit == "oz") "${ounces(consumedMl)} of ${ounces(goalMl)} oz" else
    NumberFormat.getIntegerInstance().let { "${it.format(consumedMl)} of ${it.format(goalMl)} ml" }

  private fun ounces(ml: Int): String =
    String.format(Locale.getDefault(), "%.1f", ml / 29.5735).removeSuffix(".0").removeSuffix(",0")
}

/**
 * Dresses finished notifications in Mochi's look. Channels, sounds, intents and privacy stay as
 * they were. Android 16 gets its own progress style; older versions get a small river card inside
 * the system's frame.
 */
object MochiNotification {
  private const val PROGRESS_STYLE_SDK = 36

  /** `message` is the first part of `text`, for when today's amount takes the other half. */
  fun reminder(
    context: Context,
    base: Notification,
    title: CharSequence?,
    text: CharSequence?,
    message: CharSequence?,
    mood: MochiMood,
    progress: MochiProgress?,
    actions: List<Notification.Action>,
    sdk: Int = Build.VERSION.SDK_INT
  ): Notification {
    val builder = dressed(context, base)
      .setContentTitle(title)
      .setActions(*actions.toTypedArray())
    return if (sdk >= PROGRESS_STYLE_SDK && Build.VERSION.SDK_INT >= PROGRESS_STYLE_SDK) {
      // The portrait leaves too little room for the amount in the header.
      val words = if (progress == null) text else "${progress.label} today. ${message ?: ""}".trim()
      builder.setLargeIcon(Icon.createWithResource(context, mood.portrait))
        .setContentText(words)
        .setStyle(
          if (progress == null) Notification.BigTextStyle().bigText(words) else progressStyle(context, progress)
        )
        .build()
    } else {
      builder.setLargeIcon(null as Icon?)
        .setContentText(text)
        .setSubText(progress?.label)
        .setStyle(Notification.DecoratedCustomViewStyle())
        .setCustomContentView(small(context, title, text, mood))
        .setCustomBigContentView(large(context, title, text, mood, progress))
        .build()
    }
  }

  /** News from the app itself: a picture card with Mochi. */
  fun card(context: Context, base: Notification, title: CharSequence?, text: CharSequence?, mood: MochiMood): Notification {
    val style = Notification.BigPictureStyle()
      // The big picture already shows Mochi.
      .bigLargeIcon(null as Icon?)
      .setBigContentTitle(title)
      .setSummaryText(text)
    // Newer versions read the picture themselves, so it never has to fit in the app's memory.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) style.bigPicture(Icon.createWithResource(context, mood.scene))
    else style.bigPicture(BitmapFactory.decodeResource(context.resources, mood.scene))
    return dressed(context, base)
      .setLargeIcon(Icon.createWithResource(context, mood.portrait))
      .setStyle(style)
      .build()
  }

  private fun dressed(context: Context, base: Notification) =
    Notification.Builder.recoverBuilder(context, base)
      .setSmallIcon(R.drawable.notification_mochi)
      .setColor(context.getColor(R.color.notification_accent))

  /** Mochi swims along the river towards the full mug, one quarter of the goal at a time. */
  @RequiresApi(PROGRESS_STYLE_SDK)
  private fun progressStyle(context: Context, progress: MochiProgress): Notification.ProgressStyle {
    val river = context.getColor(R.color.notification_river)
    return Notification.ProgressStyle()
      .setProgressSegments(List(4) { Notification.ProgressStyle.Segment(250).setColor(river) })
      .setProgress((progress.share * 1000).roundToInt())
      .setStyledByProgress(true)
      .setProgressTrackerIcon(Icon.createWithResource(context, R.drawable.notification_tracker))
      .setProgressEndIcon(Icon.createWithResource(context, R.drawable.notification_goal))
  }

  private fun small(context: Context, title: CharSequence?, text: CharSequence?, mood: MochiMood) =
    RemoteViews(context.packageName, R.layout.notification_mochi_small).apply {
      setTextViewText(R.id.notification_title, title)
      setTextViewText(R.id.notification_message, text)
      setImageViewResource(R.id.notification_portrait, mood.portrait)
    }

  private fun large(context: Context, title: CharSequence?, text: CharSequence?, mood: MochiMood, progress: MochiProgress?) =
    RemoteViews(context.packageName, R.layout.notification_mochi_large).apply {
      setTextViewText(R.id.notification_title, title)
      setTextViewText(R.id.notification_message, text)
      setImageViewResource(R.id.notification_scene, mood.scene)
      if (progress == null) setViewVisibility(R.id.notification_progress, View.GONE)
      else {
        setImageViewBitmap(R.id.notification_progress, riverBar(context, progress))
        setContentDescription(R.id.notification_progress, progress.label)
      }
    }

  /** The same swim as on Android 16, painted once: older progress bars cannot carry Mochi along. */
  private fun riverBar(context: Context, progress: MochiProgress): Bitmap {
    val bitmap = Bitmap.createBitmap(900, 84, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    val picture = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)
    val water = Paint(Paint.ANTI_ALIAS_FLAG)
    val end = 806f
    val gap = 8f
    val length = (end - gap * 3) / 4
    val top = 32f
    val reach = progress.share * 4
    for (part in 0..3) {
      val left = part * (length + gap)
      water.color = context.getColor(R.color.notification_track)
      canvas.drawRoundRect(RectF(left, top, left + length, top + 22f), 11f, 11f, water)
      val filled = (reach - part).coerceIn(0f, 1f)
      if (filled > 0f) {
        canvas.save()
        canvas.clipRect(left, top, left + length * filled, top + 22f)
        water.color = context.getColor(R.color.notification_river)
        canvas.drawRoundRect(RectF(left, top, left + length, top + 22f), 11f, 11f, water)
        canvas.restore()
      }
    }
    fun paste(id: Int, box: RectF) {
      val image = BitmapFactory.decodeResource(context.resources, id)
      canvas.drawBitmap(image, null, box, picture)
    }
    paste(R.drawable.notification_goal, RectF(824f, 6f, 900f, 82f))
    val center = (end * progress.share).coerceIn(50f, end - 50f)
    paste(R.drawable.notification_tracker, RectF(center - 50f, 1f, center + 50f, 83f))
    return bitmap
  }
}
