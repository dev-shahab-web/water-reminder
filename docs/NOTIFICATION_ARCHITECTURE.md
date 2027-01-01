# Notification Architecture

Review reminders and Google Play update notifications use a separate native
WorkManager pipeline. See [Play reviews and app updates](APP_ENGAGEMENT.md) for
their cadence, channels, preferences, deep links, and testing requirements.

## Purpose

Notifications are platform capabilities exposed through a stable app service layer.

## Rules

- Feature modules do not call Expo Notifications directly.
- Permission requests are centralized.
- Scheduling and cancellation use typed platform APIs.
- Notification payloads must be versioned or structured enough for safe deep linking.
- Notification handlers should delegate to navigation or feature services without embedding business logic.

## Responsibilities

Platform notifications own:

- Permission status
- Permission prompts
- Scheduling
- Cancellation
- Notification listeners
- Payload normalization

Modules own:

- Deciding when a domain event requires notification scheduling
- Providing schedule data through repository/service APIs

## Reminder Notification Infrastructure

Reminder notifications use the following platform contracts:

- `src/platform/notifications/notification-actions.ts`
- `src/platform/notifications/notification-channels.ts`
- `src/platform/notifications/notification-service.ts`
- `src/modules/reminders/services/reminder-notification-factory.ts`

Android channels:

- `hydration-gentle-v1`: quiet, silent, low-disruption reminders.
- `hydration-active-v2`: pops up with the system-default notification sound and vibration, high importance. It replaces `hydration-active-v1`, whose importance was too low for a pop-up; the old channel is deleted, and stays off if the user had switched it off.
- `hydration-snooze-v1`: legacy quiet snooze channel kept for existing installs. New snoozed reminders use the current effective Gentle or Active channel.

Android users may override channel behavior in system settings. The app preference represents what Water Reminder requests for future notification content; the Android channel state represents what the OS/user currently allows. The app must not claim it can force sound, vibration, or visibility after a user changes OS-level channel preferences.

Permission:

- `requestNotificationPermissions` always asks Android when the permission is missing. Expo's `canAskAgain` is also false after the question was closed without an answer or the app was restored from a backup, so it must not stop the request.
- `needsSettings` is true when Android refuses without showing its question. The app then offers Android's notification settings and turns reminders on when the user comes back with the permission.
- Reminders that are on while the permission is missing stay on and show as blocked. They are planned again as soon as the permission returns.

Sound preferences:

- `silent`: schedules through the quiet reminder channel and sets content sound to `false`.
- `system_default`: schedules through the active reminder channel and sets content sound to `default`.
- Legacy `device_picker` values are treated as device-managed active-channel sound preferences. The app does not present an in-app tone picker.

Sound settings navigation:

- Gentle mode renders sound as `Silent` and does not open any settings.
- Active mode renders sound as `System default` and opens Android notification settings for `hydration-active-v2` where supported.
- The app initializes notification channels before opening settings so `hydration-active-v2` exists before Android displays channel controls.
- Fallback order is specific channel settings, app notification settings, generic app settings, then a non-blocking message if no settings destination opens.

The Test Notification action must use the same `ReminderNotificationFactory` and `scheduleLocalNotification` pipeline as real reminders. It may only differ by delivery time and `source: 'test'` metadata. Repeated test taps replace the previous pending test notification using the stable `hydration-reminder-test` identifier.

Schedule ownership:

- Base Gentle reminders use `hydration-gentle-v1` only.
- Base Active reminders use `hydration-active-v2` only.
- Snoozed reminders use the current effective mode channel and never mutate the base schedule.
- Gentle snoozes remain quiet through `hydration-gentle-v1`.
- Active snoozes remain noticeable through `hydration-active-v2`, including system-default sound and vibration when enabled.
- Test reminders use the current effective mode channel and are never persisted as base scheduled IDs.
- No new real reminder should use Android's legacy `default` channel.
- Base reminders are scheduled as a rolling local schedule, currently seven days ahead, so reminders can continue on future days even if the app is not opened every morning.
- Today's hydration total affects today's reminder eligibility and smart frequency. Future days assume a fresh daily total of zero because the app has no backend or always-on hydration calculation.

Schedule reconciliation:

- `reconcileReminderSchedule` serializes base schedule rebuilds.
- Reconciliation reads canonical reminder preferences before scheduling and aborts if the request was started from stale preference state.
- Reconciliation writes only schedule-owned fields back to UI state: scheduled ids, pending snooze ids, pending snooze target, and timezone.
- Before returning or rebuilding, it audits Expo's currently scheduled notifications, not only MMKV IDs.
- Hydration reminders are classified by structured metadata and the `hydration-reminder-` legacy identifier prefix.
- Legacy, default-channel, mismatched-mode, duplicate-occurrence, stale, and orphaned hydration reminders are canceled.
- If Expo's scheduled-notification inspection result omits a channel id, valid structured reminder metadata is preserved instead of being treated as a channel mismatch.
- Unrelated app notifications are preserved.
- Reconciliation is idempotent and may force a rebuild when persisted IDs are missing from Expo's scheduled queue.
- Reconciliation replaces the full rolling base schedule when reminder preferences, timezone, goal, or today's progress bucket changes.

Controlled preference updates:

- Vibration and Enable Snooze each have one logical event owner: the nested React Native `Switch`.
- The surrounding preference row is visual only and must not attach a second toggle handler.
- Each boolean preference update receives a monotonic operation id in development diagnostics.
- Development diagnostics trace handler entry, canonical read, canonical write, hook state update, schedule reconciliation start/finish, rerender value, and stale reconciliation ignores.
- Async reconciliation must never replace `vibrationEnabled` or `snoozeEnabled` from an older preference snapshot.

Activation state:

- `not_configured`: reminders have not completed a successful app-level enable flow.
- `enabled`: the user enabled reminders and the app may schedule local notifications when OS permission allows.
- `disabled_by_user`: the user explicitly chose not to use reminders or turned them off.

Android notification permission alone does not mean reminders are enabled. The app enables reminders only through the user-facing enable flow or a one-time migration from a previously stored onboarding intent of `enabled`. This prevents launch-time permission checks from re-enabling reminders after a user deliberately turns them off.

First successful activation defaults:

- When a not-configured user grants notification permission, Water Reminder enables Active reminders by default.
- The first activation schedule is 09:00 to 00:00, every 60 minutes.
- First activation uses system-default notification sound and vibration.
- These defaults are applied once only. Re-enabling reminders after a user explicitly turned them off preserves the user's existing reminder choices.

Notification category:

- `water_reminder.hydration_reminder.v1`

Action identifiers:

- `water_reminder.reminder.drink`
- `water_reminder.reminder.snooze`
- `water_reminder.reminder.dismiss`

Action identifiers are not user-facing copy and must remain stable for native callbacks and idempotency.

Action foreground behavior:

- Drink now may foreground the app because it commits a hydration entry and refreshes the Home surface.
- Snooze is registered with `opensAppToForeground: false` so a successful Expo notification response can schedule the one-off snooze and dismiss the current notification without visibly opening Water Reminder.
- Dismiss is registered with `opensAppToForeground: false`.
- Expo still owns response delivery. If the app process is killed, non-foreground Snooze handling is not guaranteed without a native Android receiver. Water Reminder does not currently include a custom native action receiver.

## Mochi Notification Appearance

The look is native and applied at delivery, so reminders that were scheduled earlier get it too. `MochiNotification.kt` in `plugins/water-reminder-notifications` draws every Water Reminder notification on the phone:

- Reminders on Android 16 and newer use the system `ProgressStyle`: Mochi moves along a river of four quarters towards a full mug, with today's amount in the text.
- Reminders on Android 9 to 15 use `DecoratedCustomViewStyle`: a small river scene with the same progress bar, painted once at delivery.
- The Plus tip, review request and update notice use `BigPictureStyle` with a river scene.

Rules:

- Today's amount is read on the device at delivery. It is never stored in the notification payload. If it cannot be read, the progress is left out instead of showing an old number.
- Reminders are not Live Updates. Android reserves those for ongoing activities the user started.
- Any drawing failure falls back to the standard notification. Appearance must never prevent delivery.
- Mood follows the clock: day 06:00–16:59, dusk 17:00–19:59, otherwise night. `NotificationPreview` in the app uses the same hours and the same pictures from `assets/mochi/notifications`.
- Collapsed content must fit 48dp. In the expanded layout the words come before the pictures.

## Metadata Contract

Reminder notification data:

```ts
type ReminderNotificationData = {
  type: 'hydration_reminder';
  schemaVersion: 1;
  occurrenceId?: string;
  source: 'scheduled' | 'snoozed' | 'test';
};
```

Rules:

- Treat notification data as untrusted runtime input.
- Parse with the reminder metadata guard before handling.
- Do not store hydration amounts, goals, reminder times, schedules, Health Connect identifiers, user identifiers, or telemetry-sensitive values in notification payloads.

## Action Lifecycle

Regular notification tap:

```txt
Expo notification response
-> AppShell
-> Home
-> reminderPulse
```

Drink now action:

```txt
Expo notification response
-> reminder action service
-> idempotency check by occurrenceId
-> existing hydration log thunk
-> SQLite write
-> Redux update
-> widget refresh
-> Health Connect best-effort queue
-> reload today's entries
-> reconcile reminder schedule
-> dismiss handled notification
-> Home
```

Snooze action:

```txt
Expo notification response
-> reminder action service
-> snooze manager
-> cancel previous pending snooze
-> compute one-off snooze target timestamp
-> inspect currently presented notifications
-> skip creating another notification only if another hydration reminder is already visible
-> schedule one one-off snoozed reminder on the current mode channel
-> persist pending snooze id and target timestamp
-> audit Expo scheduled notification queue
-> dismiss handled notification
```

Snooze/base schedule policy:

- Snooze never mutates the base reminder schedule.
- At most one pending snoozed reminder may exist.
- A new snooze replaces the previous pending snooze.
- Snooze timing is honored even when the target is near a scheduled normal reminder.
- If another hydration reminder is already visible in the notification tray, the snooze action skips creating an additional pending notification.
- The notification being acted on is ignored for the visible-notification check because it will be dismissed after the action is handled.
- Snoozed reminders keep the same Drink now, Snooze, and Dismiss actions as normal reminders so users can snooze repeatedly.
- Hydration logging clears a pending snooze only after local persistence succeeds.
- Pause, disable, goal completion, and schedule-setting changes clear pending snooze state without canceling unrelated normal notification IDs.
- Snooze diagnostics log action receipt, handler entry, preference loading, target calculation, schedule request, returned notification id, persistence, scheduled queue audit, and delivery receipt when Expo reports delivery. Diagnostics must not log hydration history, amounts, goals, Health Connect identifiers, or reminder schedules beyond the one snooze target needed to debug delivery.

Dismiss action:

```txt
Expo notification response
-> dismiss handled notification
-> no hydration log
-> no schedule mutation
```

## Android Limitations

- Expo notification actions are handled by JavaScript when Expo delivers a notification response.
- Actions that do not foreground the app are not guaranteed to trigger JavaScript if the app process is killed.
- Local notifications can be delayed by Doze mode, battery optimization, OEM restrictions, reboot behavior, and notification-channel overrides.
- Water Reminder must never bypass Do Not Disturb or use alarm semantics.

## Future Considerations

Notification architecture must support reminders, medicine schedules, habits, and other recurring workflows.

Persistent reminder mode is intentionally future-only. It must not be exposed until product review confirms it can remain calm, non-coercive, and respectful of Android notification policy.
