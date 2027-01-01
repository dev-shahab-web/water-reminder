import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { requestNotificationPermissions } from './notification-service';

type Permission = { canAskAgain: boolean; granted: boolean; status: string };
const mockGetPermissions = jest.fn<() => Promise<Permission>>();
const mockRequestPermissions = jest.fn<() => Promise<Permission>>();

jest.mock('expo-notifications', () => ({
  getPermissionsAsync: () => mockGetPermissions(),
  requestPermissionsAsync: () => mockRequestPermissions(),
}));

const granted = { canAskAgain: true, granted: true, status: 'granted' };
const denied = { canAskAgain: true, granted: false, status: 'denied' };
const silent = { canAskAgain: false, granted: false, status: 'denied' };

describe('notification permission', () => {
  beforeEach(() => {
    mockGetPermissions.mockReset();
    mockRequestPermissions.mockReset();
  });

  it('does not ask when notifications are already allowed', async () => {
    mockGetPermissions.mockResolvedValue(granted);

    await expect(requestNotificationPermissions()).resolves.toMatchObject({ granted: true });
    expect(mockRequestPermissions).not.toHaveBeenCalled();
  });

  it('asks Android even when Expo believes it cannot ask again', async () => {
    mockGetPermissions.mockResolvedValue(silent);
    mockRequestPermissions.mockResolvedValue(granted);

    await expect(requestNotificationPermissions()).resolves.toMatchObject({
      granted: true,
      needsSettings: false,
    });
  });

  it.each([
    { after: denied, before: denied, needsSettings: false, when: 'the question was declined' },
    { after: silent, before: denied, needsSettings: false, when: 'it was just declined for good' },
    { after: silent, before: silent, needsSettings: true, when: 'Android refuses silently' },
  ])('needsSettings is $needsSettings when $when', async ({ after, before, needsSettings }) => {
    mockGetPermissions.mockResolvedValue(before);
    mockRequestPermissions.mockResolvedValue(after);

    await expect(requestNotificationPermissions()).resolves.toMatchObject({
      granted: false,
      needsSettings,
    });
  });
});
