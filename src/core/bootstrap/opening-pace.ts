import { Linking } from 'react-native';

import { getOnboardingState } from '@modules/onboarding';
import { hasNotificationResponse } from '@platform/notifications';

/** 1 is the full welcome. Undefined goes straight to the app. */
export type OpeningPace = number | undefined;

const patienceMs = 250;

/**
 * The first visit gets the whole opening and every other one a short version. Someone who
 * taps a reminder, a widget or a link wants to be there right away.
 */
export const getOpeningPace = async (): Promise<OpeningPace> => {
  if (!getOnboardingState().onboardingCompleted) return 1;
  try {
    const cameForSomething = await Promise.race([
      Promise.all([Linking.getInitialURL(), hasNotificationResponse()]).then(
        ([url, answered]) => Boolean(url) || answered,
      ),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), patienceMs)),
    ]);
    return cameForSomething ? undefined : 0.45;
  } catch {
    return undefined;
  }
};
