import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Platform } from 'react-native';

import {
  HYDRATION_ACTIVE_CHANNEL_ID,
  HYDRATION_GENTLE_CHANNEL_ID,
  HYDRATION_SNOOZE_CHANNEL_ID,
  ensureNotificationChannels,
  hydrationReminderChannelDefinitions,
  hydrationReminderChannelIds,
  resetNotificationChannelInitializationForTests,
  setNotificationChannelCreatorForTests,
} from './notification-channels';

const mockSetNotificationChannelAsync = jest.fn(
  async (_id: string, _configuration: unknown) => null,
);

const mockDeleteNotificationChannelAsync = jest.fn(async (_id: string) => undefined);
const mockGetNotificationChannelAsync = jest.fn(
  async (_id: string): Promise<{ importance: number } | null> => null,
);

const setPlatform = (os: typeof Platform.OS): void => {
  Object.defineProperty(Platform, 'OS', {
    configurable: true,
    value: os,
  });
};

jest.mock('expo-notifications', () => ({
  AndroidImportance: {
    DEFAULT: 5,
    HIGH: 6,
    LOW: 4,
  },
  deleteNotificationChannelAsync: (id: string) => mockDeleteNotificationChannelAsync(id),
  getNotificationChannelAsync: (id: string) => mockGetNotificationChannelAsync(id),
  setNotificationChannelAsync: (id: string, configuration: unknown) =>
    mockSetNotificationChannelAsync(id, configuration),
}));

describe('notification channels', () => {
  beforeEach(() => {
    mockSetNotificationChannelAsync.mockClear();
    mockDeleteNotificationChannelAsync.mockClear();
    resetNotificationChannelInitializationForTests();
    setNotificationChannelCreatorForTests(async ({ configuration, id }) => {
      await mockSetNotificationChannelAsync(id, configuration);
    });
    setPlatform('android');
  });

  it('defines exactly the approved hydration channel identifiers', () => {
    expect(hydrationReminderChannelIds).toEqual([
      'hydration-gentle-v1',
      'hydration-active-v2',
      'hydration-snooze-v1',
    ]);
    expect(new Set(hydrationReminderChannelIds).size).toBe(3);
  });

  it('configures Gentle as silent with vibration disabled', () => {
    const gentle = hydrationReminderChannelDefinitions.find(
      (definition) => definition.id === HYDRATION_GENTLE_CHANNEL_ID,
    );

    expect(gentle?.configuration).toMatchObject({
      enableVibrate: false,
      importance: 4,
      sound: null,
    });
  });

  it('configures Active to pop up with sound and vibration', () => {
    const active = hydrationReminderChannelDefinitions.find(
      (definition) => definition.id === HYDRATION_ACTIVE_CHANNEL_ID,
    );

    expect(active?.configuration).toMatchObject({
      enableVibrate: true,
      importance: 6,
      sound: 'default',
    });
  });

  it('configures Snooze with a quiet fixed behavior', () => {
    const snooze = hydrationReminderChannelDefinitions.find(
      (definition) => definition.id === HYDRATION_SNOOZE_CHANNEL_ID,
    );

    expect(snooze?.configuration).toMatchObject({
      enableVibrate: false,
      importance: 4,
      sound: null,
    });
  });

  it('creates the approved Android channels once through the platform abstraction', async () => {
    await ensureNotificationChannels();
    await ensureNotificationChannels();

    expect(mockSetNotificationChannelAsync).toHaveBeenCalledTimes(3);
    expect(mockSetNotificationChannelAsync.mock.calls.map((call) => call[0])).toEqual([
      HYDRATION_GENTLE_CHANNEL_ID,
      HYDRATION_ACTIVE_CHANNEL_ID,
      HYDRATION_SNOOZE_CHANNEL_ID,
    ]);
  });

  it.each([
    { expected: 6, old: 5 },
    { expected: 2, old: 2 },
  ])(
    'replaces the old Active channel of importance $old with $expected',
    async ({ expected, old }) => {
      mockGetNotificationChannelAsync.mockResolvedValueOnce({ importance: old });

      await ensureNotificationChannels();

      expect(mockSetNotificationChannelAsync).toHaveBeenCalledWith(
        HYDRATION_ACTIVE_CHANNEL_ID,
        expect.objectContaining({ importance: expected }),
      );
      expect(mockDeleteNotificationChannelAsync).toHaveBeenCalledWith('hydration-active-v1');
    },
  );

  it('is safe on non-Android platforms', async () => {
    setPlatform('web');

    await ensureNotificationChannels();

    expect(mockSetNotificationChannelAsync).not.toHaveBeenCalled();
  });

  it('handles channel initialization failures without throwing', async () => {
    mockSetNotificationChannelAsync.mockRejectedValueOnce(new Error('native unavailable'));

    await expect(ensureNotificationChannels()).resolves.toBeUndefined();
  });
});
