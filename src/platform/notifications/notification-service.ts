import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { logger } from '@core/logger';
import { isPremiumNotification } from './premium-notification';

import {
  DEFAULT_NOTIFICATION_ACTION,
  REMINDER_ACTION_DISMISS,
  REMINDER_ACTION_DRINK,
  REMINDER_ACTION_SNOOZE,
  REMINDER_NOTIFICATION_CATEGORY,
  REMINDER_NOTIFICATION_CATEGORY_WITHOUT_SNOOZE,
  isReminderNotificationData,
  reminderNotificationActionLabels,
} from './notification-actions';
import {
  ensureNotificationChannels,
  type HydrationReminderChannelId,
} from './notification-channels';

export type NotificationRegistrationStatus = {
  canAskAgain: boolean;
  granted: boolean;
  status: Notifications.PermissionStatus;
};

export type NotificationPermissionRequestResult = NotificationRegistrationStatus & {
  /** Android stays silent when asked, so only its settings can turn notifications on. */
  needsSettings: boolean;
};

export type LocalNotificationRequest = {
  androidChannelId?: HydrationReminderChannelId;
  body: string;
  categoryIdentifier?: string;
  data?: Record<string, unknown>;
  date: Date;
  identifier?: string;
  sound?: false | 'default';
  title: string;
  vibrate?: number[];
};

export type NotificationResponsePayload = {
  actionIdentifier: string;
  data: Record<string, unknown>;
  notificationIdentifier: string;
};

export type ScheduledLocalNotification = {
  androidChannelId?: string;
  data: Record<string, unknown>;
  identifier: string;
};

export type PresentedLocalNotification = {
  data: Record<string, unknown>;
  identifier: string;
};

export const requestNotificationPermissions =
  async (): Promise<NotificationPermissionRequestResult> => {
    const existing = await Notifications.getPermissionsAsync();

    // `canAskAgain` is also false after the question was closed without an answer or the app was
    // restored from a backup, although Android would still show it. So always ask: when Android
    // really refuses, it answers at once without showing anything.
    const { canAskAgain, granted, status } = existing.granted
      ? existing
      : await Notifications.requestPermissionsAsync();

    return {
      canAskAgain,
      granted,
      needsSettings: !granted && !existing.canAskAgain && !canAskAgain,
      status,
    };
  };

export const getNotificationRegistrationStatus =
  async (): Promise<NotificationRegistrationStatus> => {
    const permissions = await Notifications.getPermissionsAsync();

    return {
      canAskAgain: permissions.canAskAgain,
      granted: permissions.granted,
      status: permissions.status,
    };
  };

export const initializeNotifications = async (): Promise<NotificationRegistrationStatus> => {
  await initializeNotificationInfrastructure();

  return getNotificationRegistrationStatus();
};

let categorySetupPromise: Promise<void> | null = null;
let receivedTraceSubscription: Notifications.Subscription | undefined;

export const initializeNotificationInfrastructure = async (): Promise<void> => {
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => ({
      // Android reports the default sound as 'custom'. A reminder marked silent here also
      // loses its pop-up while the app is open.
      shouldPlaySound: notification.request.content.sound !== null,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });

  await Promise.all([ensureNotificationChannels(), ensureNotificationCategories()]);
  ensureReminderDeliveryTrace();
};

export const ensureNotificationCategories = async (): Promise<void> => {
  if (Platform.OS === 'web') {
    return;
  }

  if (categorySetupPromise) {
    return categorySetupPromise;
  }

  const actions = [
    {
      buttonTitle: reminderNotificationActionLabels[REMINDER_ACTION_DRINK],
      identifier: REMINDER_ACTION_DRINK,
      options: { opensAppToForeground: true },
    },
    {
      buttonTitle: reminderNotificationActionLabels[REMINDER_ACTION_SNOOZE],
      identifier: REMINDER_ACTION_SNOOZE,
      // Foreground delivery also handles actions after the JS process exits.
      options: { opensAppToForeground: true },
    },
    {
      buttonTitle: reminderNotificationActionLabels[REMINDER_ACTION_DISMISS],
      identifier: REMINDER_ACTION_DISMISS,
      options: { opensAppToForeground: false },
    },
  ];
  categorySetupPromise = Promise.all([
    Notifications.setNotificationCategoryAsync(
      REMINDER_NOTIFICATION_CATEGORY_WITHOUT_SNOOZE,
      actions.filter((action) => action.identifier !== REMINDER_ACTION_SNOOZE),
    ),
    Notifications.setNotificationCategoryAsync(REMINDER_NOTIFICATION_CATEGORY, actions),
  ])
    .then(() => undefined)
    .catch((error: unknown) => {
      categorySetupPromise = null;
      logger.warn('Unable to initialize notification categories.', { error });
    });

  return categorySetupPromise;
};

export const resetNotificationCategoryInitializationForTests = (): void => {
  categorySetupPromise = null;
  receivedTraceSubscription = undefined;
};

const ensureReminderDeliveryTrace = (): void => {
  if (receivedTraceSubscription !== undefined) {
    return;
  }

  receivedTraceSubscription = Notifications.addNotificationReceivedListener((notification) => {
    const data = notification.request.content.data;

    if (!isReminderNotificationData(data)) {
      return;
    }

    logger.info('Reminder notification delivered.', {
      identifier: notification.request.identifier,
      source: data.source,
    });
  });
};

export const scheduleLocalNotification = async ({
  androidChannelId,
  body,
  categoryIdentifier,
  data,
  date,
  identifier,
  sound = false,
  title,
  vibrate,
}: LocalNotificationRequest): Promise<string | undefined> => {
  try {
    return await Notifications.scheduleNotificationAsync({
      content: {
        body,
        data: data ?? {
          source: 'hydration-reminder',
        },
        ...(categoryIdentifier === undefined ? {} : { categoryIdentifier }),
        ...(vibrate === undefined ? {} : { vibrate }),
        sound,
        title,
      },
      ...(identifier === undefined ? {} : { identifier }),
      trigger: {
        ...(androidChannelId === undefined ? {} : { channelId: androidChannelId }),
        date,
        type: Notifications.SchedulableTriggerInputTypes.DATE,
      },
    });
  } catch (error) {
    logger.warn('Unable to schedule local notification.', { error });
    return undefined;
  }
};

export const cancelLocalNotifications = async (identifiers: readonly string[]): Promise<void> => {
  await Promise.all(
    identifiers.map(async (identifier) => {
      try {
        await Notifications.cancelScheduledNotificationAsync(identifier);
      } catch (error) {
        logger.warn('Unable to cancel scheduled notification.', { error, identifier });
      }
    }),
  );
};

export const getScheduledLocalNotifications = async (): Promise<ScheduledLocalNotification[]> => {
  try {
    const requests = await Notifications.getAllScheduledNotificationsAsync();

    return requests.map((request) => {
      const trigger = request.trigger as { channelId?: unknown } | null;
      const channelId = trigger?.channelId;

      return {
        ...(typeof channelId === 'string' ? { androidChannelId: channelId } : {}),
        data: request.content.data ?? {},
        identifier: request.identifier,
      };
    });
  } catch (error) {
    logger.warn('Unable to inspect scheduled notifications.', { error });
    return [];
  }
};

export const getPresentedLocalNotifications = async (): Promise<PresentedLocalNotification[]> => {
  try {
    const notifications = await Notifications.getPresentedNotificationsAsync();

    return notifications.map((notification) => ({
      data: notification.request.content.data ?? {},
      identifier: notification.request.identifier,
    }));
  } catch (error) {
    logger.warn('Unable to inspect presented notifications.', { error });
    return [];
  }
};

export const dismissPresentedNotification = async (identifier: string): Promise<void> => {
  try {
    await Notifications.dismissNotificationAsync(identifier);
  } catch (error) {
    logger.warn('Unable to dismiss notification.', { error, identifier });
  }
};

export const addNotificationResponseListener = (
  listener: (response: NotificationResponsePayload) => void | Promise<void>,
): Notifications.Subscription => {
  let active = true;
  const handled = new Set<string>();
  const responseKey = (response: Notifications.NotificationResponse): string => {
    const data = response.notification.request.content.data;
    if (isPremiumNotification(data ?? {}))
      return `${response.notification.request.identifier}:${response.notification.date}:${response.actionIdentifier}`;
    const occurrenceId = isReminderNotificationData(data) ? data.occurrenceId : undefined;
    return `${occurrenceId ?? response.notification.request.identifier}:${response.actionIdentifier}`;
  };
  const receive = async (response: Notifications.NotificationResponse) => {
    if (!active) return;
    const data = response.notification.request.content.data;
    const key = responseKey(response);
    if (handled.has(key)) return;

    if (
      data?.source === 'hydration-reminder' ||
      isReminderNotificationData(data) ||
      isPremiumNotification(data ?? {})
    ) {
      logger.info('Notification action received.', {
        actionIdentifier: response.actionIdentifier,
        notificationIdentifier: response.notification.request.identifier,
        source:
          isReminderNotificationData(data) || isPremiumNotification(data ?? {})
            ? data?.source
            : 'legacy',
      });
      handled.add(key);
      try {
        await listener({
          actionIdentifier: response.actionIdentifier,
          data: data ?? {},
          notificationIdentifier: response.notification.request.identifier,
        });
        const last = await Notifications.getLastNotificationResponseAsync();
        if (last !== null && responseKey(last) === key) {
          await Notifications.clearLastNotificationResponseAsync();
        }
      } catch (error) {
        handled.delete(key);
        logger.warn('Unable to handle notification action.', { error });
      }
    }
  };
  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    void receive(response);
  });
  // Cold-start responses may arrive before AppShell mounts. Subscribe first,
  // then replay the native response; the key above prevents double execution.
  void Notifications.getLastNotificationResponseAsync()
    .then((response) => {
      if (response !== null) return receive(response);
    })
    .catch((error: unknown) =>
      logger.warn('Unable to read initial notification action.', { error }),
    );

  return {
    remove: () => {
      active = false;
      subscription.remove();
    },
  };
};

/** Whether a tap on a notification opened the app. */
export const hasNotificationResponse = async (): Promise<boolean> =>
  (await Notifications.getLastNotificationResponseAsync()) !== null;

export const isDefaultNotificationAction = (actionIdentifier: string): boolean => {
  return actionIdentifier === DEFAULT_NOTIFICATION_ACTION;
};
