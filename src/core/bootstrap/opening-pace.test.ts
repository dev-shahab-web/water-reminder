import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Linking } from 'react-native';

import appConfig from '../../../app.json';
import { openingColors } from '@modules/hydration/components/mochi-opening';
import { getOpeningPace } from './opening-pace';

let mockCompleted = true;
const mockAnswered = jest.fn<() => Promise<boolean>>();
jest.mock('@modules/onboarding', () => ({
  getOnboardingState: () => ({ onboardingCompleted: mockCompleted }),
}));
jest.mock('@platform/notifications', () => ({ hasNotificationResponse: () => mockAnswered() }));
jest.mock('react-native-reanimated', () => ({}));
jest.mock('@modules/hydration/components/mochi-otter', () => ({}));
jest.mock('@shared/motion/motion-provider', () => ({}));

describe('the opening', () => {
  const link = jest.spyOn(Linking, 'getInitialURL');
  beforeEach(() => {
    mockCompleted = true;
    mockAnswered.mockResolvedValue(false);
    link.mockResolvedValue(null);
  });

  it('plays in full on the first visit', async () => {
    mockCompleted = false;
    await expect(getOpeningPace()).resolves.toBe(1);
  });

  it('is quick on every other visit', async () => {
    await expect(getOpeningPace()).resolves.toBeLessThan(1);
  });

  it('steps aside for a reminder, a widget or a link', async () => {
    mockAnswered.mockResolvedValue(true);
    await expect(getOpeningPace()).resolves.toBeUndefined();
    mockAnswered.mockResolvedValue(false);
    link.mockResolvedValue('waterreminder://quick-add');
    await expect(getOpeningPace()).resolves.toBeUndefined();
  });

  it('never keeps the app waiting', async () => {
    mockAnswered.mockReturnValue(new Promise(() => undefined));
    await expect(getOpeningPace()).resolves.toBeLessThan(1);
    mockAnswered.mockRejectedValue(new Error('unavailable'));
    await expect(getOpeningPace()).resolves.toBeUndefined();
  });

  it('starts with the very colors of the system splash screen', () => {
    const splash = appConfig.expo.plugins.find(
      (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-splash-screen',
    ) as [
      string,
      { backgroundColor: string; dark: { backgroundColor: string }; imageWidth: number },
    ];
    expect(splash[1].backgroundColor).toBe(openingColors.light);
    expect(splash[1].dark.backgroundColor).toBe(openingColors.dark);
    expect(splash[1].imageWidth).toBe(192);
  });
});
