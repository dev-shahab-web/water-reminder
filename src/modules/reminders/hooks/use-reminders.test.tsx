import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { defaultReminderPreferences } from '../repository/reminder-preferences-storage';
import type { ReminderPreferences } from '../types';
import { useReminders } from './use-reminders';

let mockStored: ReminderPreferences;
let mockGranted: boolean;
const mockEnable =
  jest.fn<
    (
      preferences: ReminderPreferences,
    ) => Promise<{ granted: boolean; needsSettings: boolean; preferences: ReminderPreferences }>
  >();
const mockDisable = jest.fn<(preferences: ReminderPreferences) => Promise<ReminderPreferences>>();
const mockOffer = jest.fn<(onOpen: () => void) => void>();

jest.mock('@platform/storage', () => ({ getStorage: jest.fn() }));
jest.mock('@platform/haptics', () => ({
  playErrorHaptic: jest.fn(async () => undefined),
  playReminderPauseHaptic: jest.fn(),
}));
jest.mock('@platform/telemetry', () => ({ trackEvent: jest.fn() }));
jest.mock('@platform/notifications', () => ({
  getNotificationRegistrationStatus: async () => ({ granted: mockGranted }),
  openActiveReminderNotificationSettings: jest.fn(),
}));
jest.mock('@modules/onboarding/repository/onboarding-storage', () => ({
  getOnboardingState: () => ({ reminderPreference: 'denied' }),
}));
jest.mock('@modules/hydration/hooks/use-quick-add-presets', () => ({
  useQuickAddPresets: () => ({ presets: [] }),
}));
jest.mock('@modules/settings/storage/settings-storage', () => {
  const settings = { measurementUnit: 'ml' };
  return { getSettingsState: () => settings, subscribeToSettings: () => () => undefined };
});
jest.mock('../repository/reminder-preferences-storage', () => ({
  ...jest.requireActual<object>('../repository/reminder-preferences-storage'),
  subscribeToReminderPreferences: () => () => undefined,
}));
jest.mock('../services/notification-settings-dialog', () => ({
  offerNotificationSettings: (onOpen: () => void) => mockOffer(onOpen),
}));
jest.mock('../services/reminder-engine', () => ({
  activateRemindersWithGrantedPermission: (preferences: ReminderPreferences) => {
    mockStored = { ...preferences, activationState: 'enabled', enabled: true };
    return mockStored;
  },
  disableReminders: (preferences: ReminderPreferences) => mockDisable(preferences),
  enableReminders: (preferences: ReminderPreferences) => mockEnable(preferences),
  getReminderStatus: ({ hasPermission }: { hasPermission: boolean }) =>
    hasPermission ? 'active' : 'blocked',
  loadReminderPreferences: () => mockStored,
  reconcileReminderSchedule: async ({ preferences }: { preferences: ReminderPreferences }) =>
    preferences,
}));

const openHook = async () => {
  const hook = await renderHook(() => useReminders({ goalAmount: 2000, totalAmount: 0 }));
  await waitFor(() => expect(hook.result.current.status).toBe(mockGranted ? 'active' : 'blocked'));
  return hook;
};

describe('the reminders switch', () => {
  let onAppState: (state: AppStateStatus) => void;

  beforeEach(() => {
    jest.clearAllMocks();
    mockStored = { ...defaultReminderPreferences };
    mockGranted = false;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      onAppState = listener;
      return { remove: jest.fn() } as never;
    });
    mockEnable.mockImplementation(async (preferences) => ({
      granted: false,
      needsSettings: true,
      preferences,
    }));
    mockDisable.mockImplementation(async (preferences) => preferences);
  });

  it('asks for the permission when reminders are on but blocked', async () => {
    mockStored = { ...defaultReminderPreferences, activationState: 'enabled', enabled: true };
    const { result } = await openHook();

    await act(async () => result.current.toggleEnabled());

    expect(mockEnable).toHaveBeenCalledTimes(1);
    expect(mockDisable).not.toHaveBeenCalled();
  });

  it('turns working reminders off', async () => {
    mockGranted = true;
    mockStored = { ...defaultReminderPreferences, activationState: 'enabled', enabled: true };
    const { result } = await openHook();

    await act(async () => result.current.toggleEnabled());

    expect(mockDisable).toHaveBeenCalledTimes(1);
    expect(mockEnable).not.toHaveBeenCalled();
  });

  it('turns reminders on after the permission was given in Android settings', async () => {
    const { result } = await openHook();
    await act(async () => result.current.toggleEnabled());
    expect(result.current.permissionMessage).toContain('Android settings');

    mockOffer.mock.calls[0]?.[0]();
    mockGranted = true;
    await act(async () => onAppState('active'));

    await waitFor(() => expect(result.current.preferences.enabled).toBe(true));
    expect(result.current.permissionMessage).toBeUndefined();
  });
});
