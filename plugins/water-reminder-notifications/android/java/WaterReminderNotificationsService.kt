package __PACKAGE__.notifications

import android.app.Notification as AndroidNotification
import android.content.Context
import android.util.Log
import __PACKAGE__.widgets.WidgetHydrationWriter
import expo.modules.notifications.notifications.model.Notification
import expo.modules.notifications.notifications.model.NotificationAction
import expo.modules.notifications.notifications.model.NotificationBehaviorRecord
import expo.modules.notifications.service.NotificationsService
import expo.modules.notifications.service.delegates.ExpoPresentationDelegate
import expo.modules.notifications.service.interfaces.PresentationDelegate
import java.time.LocalTime
import org.json.JSONObject

class WaterReminderNotificationsService : NotificationsService() {
  override fun getPresentationDelegate(context: Context): PresentationDelegate =
    WaterReminderPresentationDelegate(context)
}

private class WaterReminderPresentationDelegate(context: Context) : ExpoPresentationDelegate(context) {
  override suspend fun createNotification(
    notification: Notification,
    notificationBehavior: NotificationBehaviorRecord?
  ): AndroidNotification {
    val base = super.createNotification(notification, notificationBehavior)
    val content = notification.notificationRequest.content
    val data = content.body ?: return base

    // A rendering failure must never prevent delivery of the standard notification.
    return try {
      when {
        data.optString("type") == "hydration_reminder" && data.optInt("presentationVersion") == 1 ->
          reminder(notification, base, content.title, content.text, data)
        data.optString("source") == "premium-upgrade" ->
          MochiNotification.card(context, base, content.title, content.text, MochiMood.DUSK)
        else -> base
      }
    } catch (error: Exception) {
      Log.w("WaterReminder", "Using standard notification appearance.", error)
      base
    }
  }

  private fun reminder(
    notification: Notification,
    base: AndroidNotification,
    title: String?,
    text: String?,
    data: JSONObject
  ): AndroidNotification {
    val amount = data.optInt("amountMl", 250).coerceIn(50, 5000)
    val label = data.optString("amountLabel", "$amount mL").take(24)
    val minutes = data.optInt("snoozeMinutes", 10).takeIf { it in listOf(5, 10, 15, 30, 60) } ?: 10
    val progress = todaysProgress()
    val time = MochiMood.at(LocalTime.now().hour)

    fun action(identifier: String, name: String, foreground: Boolean): AndroidNotification.Action {
      val intent = NotificationsService.createNotificationResponseIntent(
        context, notification, NotificationAction(identifier, name, foreground)
      )
      return AndroidNotification.Action.Builder(null, name, intent).build()
    }
    val actions = mutableListOf(action("water_reminder.reminder.drink", "Log $label", true))
    if (data.optBoolean("snoozeEnabled", true)) {
      actions.add(action("water_reminder.reminder.snooze", "Snooze ${minutes}m", true))
    }
    actions.add(action("water_reminder.reminder.dismiss", "Dismiss", false))

    // For example a drink logged on the watch after the reminder was planned.
    if (progress?.reached == true) {
      return MochiNotification.reminder(
        context, base, "Goal reached!", "You and Mochi did it. Anything more is a bonus.",
        "You and Mochi did it.", MochiMood.JOY, progress, actions
      )
    }
    val mood = if (data.optString("source") == "snoozed" && time == MochiMood.DAY) MochiMood.SNOOZED else time
    val message = data.optString("message").ifEmpty { null }
    return MochiNotification.reminder(context, base, title, text, message, mood, progress, actions)
  }

  /** Null when today's total cannot be read, so an old number is never shown. */
  private fun todaysProgress(): MochiProgress? = runCatching {
    val state = WidgetHydrationWriter.refreshSnapshot(context) ?: return null
    // A failed read returns the previous snapshot, which carries its own older time.
    if (state.goalMl <= 0 || System.currentTimeMillis() - state.updatedAt > 60_000) null
    else MochiProgress(state.consumedMl, state.goalMl, state.measurementUnit)
  }.getOrNull()
}
