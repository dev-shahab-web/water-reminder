import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { appLightTheme } from '@shared/theme';
import { MochiOpening } from './mochi-opening';

let mockReduceMotion = false;
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('@shared/motion/motion-provider', () => ({
  useAppReduceMotion: () => mockReduceMotion,
}));
jest.mock('./mochi-otter', () => ({ MochiOtter: () => null }));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const { useState } = jest.requireActual<typeof import('react')>('react');
  const curve = () => (t: number) => t;
  return {
    __esModule: true,
    cancelAnimation: () => undefined,
    default: { View },
    Easing: { linear: curve, out: curve, quad: curve },
    useAnimatedStyle: (style: () => object) => style(),
    useSharedValue: (value: unknown) => useState({ set: () => undefined, value })[0],
    withRepeat: (value: unknown) => value,
    withTiming: (value: unknown) => value,
  };
});

describe('the opening', () => {
  const calls = { onCovered: jest.fn(), onDone: jest.fn(), onLeave: jest.fn() };
  const opening = () => (
    <PaperProvider theme={appLightTheme}>
      <MochiOpening {...calls} pace={1} scheme="light" />
    </PaperProvider>
  );
  const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockReduceMotion = false;
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('covers, leaves and goes away on its own', async () => {
    await render(opening());
    await wait(100);
    expect(calls.onCovered).toHaveBeenCalledTimes(1);
    expect(calls.onLeave).not.toHaveBeenCalled();
    await wait(3400);
    expect(calls.onLeave).toHaveBeenCalledTimes(1);
    expect(calls.onDone).toHaveBeenCalledTimes(1);
  });

  it('still goes away when reduced motion changes while it leaves', async () => {
    const view = await render(opening());
    await wait(3000);
    expect(calls.onLeave).toHaveBeenCalledTimes(1);
    expect(calls.onDone).not.toHaveBeenCalled();
    mockReduceMotion = true;
    await view.rerender(opening());
    await wait(1000);
    expect(calls.onDone).toHaveBeenCalledTimes(1);
  });

  it('calls nobody after it is taken away', async () => {
    const view = await render(opening());
    await wait(3000);
    await view.unmount();
    await wait(1000);
    expect(calls.onDone).not.toHaveBeenCalled();
  });
});
