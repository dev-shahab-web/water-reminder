import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Platform } from 'react-native';

import {
  REMINDER_ACTION_DISMISS,
  REMINDER_ACTION_DRINK,
  REMINDER_ACTION_SNOOZE,
  REMINDER_NOTIFICATION_CATEGORY,
} from './notification-actions';
import {
  ensureNotificationCategories,
  getPresentedLocalNotifications,
  initializeNotificationInfrastructure,
  resetNotificationCategoryInitializationForTests,
} from './notification-service';
import {
  resetNotificationChannelInitializationForTests,
  setNotificationChannelCreatorForTests,
} from './notification-channels';

const mockSetNotificationCategoryAsync = jest.fn(
  async (_identifier: string, _actions: unknown[]) => ({
    actions: [],
    identifier: REMINDER_NOTIFICATION_CATEGORY,
  }),
);
const mockSetNotificationChannelAsync = jest.fn(
  async (_id: string, _configuration: unknown) => null,
);
const mockSetNotificationHandler = jest.fn((_handler: unknown) => undefined);
const mockAddNotificationReceivedListener = jest.fn((_listener: unknown) => ({
  remove: jest.fn(),
}));
const mockGetPresentedNotificationsAsync = jest.fn(async () => [
  {
    request: {
      content: {
        data: {
          schemaVersion: 1,
          source: 'scheduled',
          type: 'hydration_reminder',
        },
      },
      identifier: 'visible-reminder',
    },
  },
]);

const setPlatform = (os: typeof Platform.OS): void => {
  Object.defineProperty(Platform, 'OS', {
    configurable: true,
    value: os,
  });
};

jest.mock('expo-notifications', () => ({
  AndroidImportance: {
    DEFAULT: 5,
    LOW: 4,
  },
  setNotificationCategoryAsync: (identifier: string, actions: unknown[]) =>
    mockSetNotificationCategoryAsync(identifier, actions),
  setNotificationChannelAsync: (id: string, configuration: unknown) =>
    mockSetNotificationChannelAsync(id, configuration),
  setNotificationHandler: (handler: unknown) => mockSetNotificationHandler(handler),
  addNotificationReceivedListener: (listener: unknown) =>
    mockAddNotificationReceivedListener(listener),
  getPresentedNotificationsAsync: () => mockGetPresentedNotificationsAsync(),
}));

describe('notification service infrastructure', () => {
  beforeEach(() => {
    mockSetNotificationCategoryAsync.mockClear();
    mockSetNotificationChannelAsync.mockClear();
    mockSetNotificationHandler.mockClear();
    mockAddNotificationReceivedListener.mockClear();
    mockGetPresentedNotificationsAsync.mockClear();
    resetNotificationCategoryInitializationForTests();
    resetNotificationChannelInitializationForTests();
    setNotificationChannelCreatorForTests(async ({ configuration, id }) => {
      await mockSetNotificationChannelAsync(id, configuration);
    });
    setPlatform('android');
  });

  it('registers the reminder category with stable Drink, Snooze, and Dismiss actions', async () => {
    await ensureNotificationCategories();

    expect(mockSetNotificationCategoryAsync).toHaveBeenCalledTimes(2);
    expect(mockSetNotificationCategoryAsync).toHaveBeenCalledWith(REMINDER_NOTIFICATION_CATEGORY, [
      {
        buttonTitle: 'Log water',
        identifier: REMINDER_ACTION_DRINK,
        options: {
          opensAppToForeground: true,
        },
      },
      {
        buttonTitle: 'Snooze',
        identifier: REMINDER_ACTION_SNOOZE,
        options: {
          opensAppToForeground: true,
        },
      },
      {
        buttonTitle: 'Dismiss',
        identifier: REMINDER_ACTION_DISMISS,
        options: {
          opensAppToForeground: false,
        },
      },
    ]);
    const categories = new Map(mockSetNotificationCategoryAsync.mock.calls);
    expect(categories.get(REMINDER_NOTIFICATION_CATEGORY)).toHaveLength(3);
    expect(categories.get('water_reminder.hydration_reminder.no_snooze.v1')).toEqual([
      {
        buttonTitle: 'Log water',
        identifier: REMINDER_ACTION_DRINK,
        options: { opensAppToForeground: true },
      },
      {
        buttonTitle: 'Dismiss',
        identifier: REMINDER_ACTION_DISMISS,
        options: { opensAppToForeground: false },
      },
    ]);
  });

  it('registers notification categories idempotently', async () => {
    await ensureNotificationCategories();
    await ensureNotificationCategories();

    expect(mockSetNotificationCategoryAsync).toHaveBeenCalledTimes(2);
  });

  it('does not register notification categories on web', async () => {
    setPlatform('web');

    await ensureNotificationCategories();

    expect(mockSetNotificationCategoryAsync).not.toHaveBeenCalled();
  });

  it('initializes foreground behavior, channels, and categories without permissions', async () => {
    await initializeNotificationInfrastructure();

    expect(mockSetNotificationHandler).toHaveBeenCalledTimes(1);
    expect(mockSetNotificationChannelAsync).toHaveBeenCalledTimes(3);
    expect(mockSetNotificationCategoryAsync).toHaveBeenCalledTimes(2);
    expect(mockAddNotificationReceivedListener).toHaveBeenCalledTimes(1);
  });

  it.each([
    { expected: true, sound: 'custom' },
    { expected: true, sound: 'default' },
    { expected: false, sound: null },
  ])('with the app open, sound $sound plays: $expected', async ({ expected, sound }) => {
    await initializeNotificationInfrastructure();
    const handler = mockSetNotificationHandler.mock.calls[0]?.[0] as {
      handleNotification: (notification: unknown) => Promise<unknown>;
    };

    await expect(
      handler.handleNotification({ request: { content: { sound } } }),
    ).resolves.toMatchObject({ shouldPlaySound: expected, shouldShowBanner: true });
  });

  it('handles category registration failures without throwing', async () => {
    mockSetNotificationCategoryAsync.mockRejectedValueOnce(new Error('category unavailable'));

    await expect(ensureNotificationCategories()).resolves.toBeUndefined();
  });

  it('maps presented notifications through the platform abstraction', async () => {
    await expect(getPresentedLocalNotifications()).resolves.toEqual([
      {
        data: {
          schemaVersion: 1,
          source: 'scheduled',
          type: 'hydration_reminder',
        },
        identifier: 'visible-reminder',
      },
    ]);
  });

  it('handles presented notification inspection failures without throwing', async () => {
    mockGetPresentedNotificationsAsync.mockRejectedValueOnce(new Error('presented unavailable'));

    await expect(getPresentedLocalNotifications()).resolves.toEqual([]);
  });
});
