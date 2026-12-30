import { describe, expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';

import { useOnboardingState } from '../hooks/use-onboarding-state';
import { setHydrationGoal } from './onboarding-storage';

const mockValues = new Map<string, unknown>();
jest.mock('@platform/storage', () => ({
  getStorage: () => ({
    getBoolean: (key: string) => mockValues.get(key),
    getNumber: (key: string) => mockValues.get(key),
    getString: (key: string) => mockValues.get(key),
    set: (key: string, value: unknown) => mockValues.set(key, value),
  }),
}));

describe('daily goal', () => {
  it('reaches a screen that is already open', () => {
    const { result } = renderHook(() => useOnboardingState());
    act(() => {
      setHydrationGoal(3000);
    });
    expect(result.current.state.hydrationGoal).toBe(3000);
  });
});
