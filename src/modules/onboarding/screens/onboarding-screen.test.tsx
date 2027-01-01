import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler } from 'react-native';
import { PaperProvider } from 'react-native-paper';

import { appLightTheme } from '@shared/theme';
import { OnboardingScreen } from './onboarding-screen';

const mockReplace = jest.fn();
const mockComplete = jest.fn();
const mockLog = jest.fn<(input: unknown) => Promise<{ amount: number }>>();
const mockEnable = jest.fn<() => Promise<{ granted: boolean; preferences: object }>>();
const mockDisable = jest.fn(async () => undefined);
const mockReconcile = jest.fn(async () => undefined);
const mockRefresh = jest.fn();
let mockCompleted = false;

jest.mock('expo-router', () => ({
  DarkTheme: { colors: {} },
  DefaultTheme: { colors: {} },
  router: { replace: (path: string) => mockReplace(path) },
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ bottom: 24, left: 0, right: 0, top: 30 }),
}));
jest.mock('react-native-reanimated', () => {
  const { ScrollView, View } = jest.requireActual<typeof import('react-native')>('react-native');
  const curve = () => (t: number) => t;
  const entering = { delay: () => entering, duration: () => entering, easing: () => entering };
  return {
    __esModule: true,
    default: { ScrollView, View },
    Easing: { back: curve, cubic: curve, in: curve, inOut: curve, out: curve, quad: curve, sin: 0 },
    FadeInDown: entering,
    FadeInUp: entering,
    ZoomIn: entering,
    useAnimatedStyle: (style: () => object) => style(),
    useDerivedValue: (value: () => unknown) => ({ value: value() }),
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => ({ set: () => undefined, value }),
    withTiming: (value: unknown) => value,
  };
});
jest.mock('@modules/hydration/components/mochi-otter', () => ({ MochiOtter: () => null }));
jest.mock('@modules/hydration/components/mochi-rig', () => ({ getDrinkMs: () => 0 }));
jest.mock('@modules/hydration/components/mochi-river', () => ({
  MochiBubble: () => null,
  MochiTouchable: () => null,
  RiverBackdrop: () => null,
  useMochiMotion: () => ({ active: true, motion: false }),
}));
jest.mock('@modules/hydration', () => ({ logHydration: (input: unknown) => input }));
jest.mock('@modules/hydration/utils/hydration-telemetry', () => ({
  trackHydrationLogSuccess: jest.fn(),
}));
jest.mock('@modules/reminders/services/reminder-engine', () => ({
  disableReminders: () => mockDisable(),
  enableReminders: () => mockEnable(),
  loadReminderPreferences: () => ({}),
  reconcileReminderSchedule: () => mockReconcile(),
}));
jest.mock('@modules/widgets', () => ({
  refreshHydrationWidgets: (reason: string) => mockRefresh(reason),
}));
jest.mock('@shared/motion', () => {
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  return { AnimatedPressableScale: Pressable };
});
jest.mock('@state/store/hooks', () => ({
  useAppDispatch: () => (input: unknown) => ({ unwrap: () => mockLog(input) }),
}));
jest.mock('../hooks/use-onboarding-state', () => ({
  useOnboardingState: () => ({
    complete: mockComplete,
    state: { onboardingCompleted: mockCompleted },
  }),
}));

const open = () =>
  render(
    <PaperProvider theme={appLightTheme}>
      <OnboardingScreen />
    </PaperProvider>,
  );
const press = async (name: string | RegExp) => {
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name }));
  });
};

describe('onboarding', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCompleted = false;
    mockEnable.mockResolvedValue({ granted: true, preferences: {} });
    mockLog.mockResolvedValue({ amount: 250 });
  });

  it('saves the chosen goal and turns reminders on', async () => {
    await open();
    await press('Let’s begin');
    await act(async () => {
      fireEvent.press(screen.getByRole('radio', { name: /Active/ }));
    });
    await press('More water');
    await press('Continue');
    await press('Turn on reminders');
    expect(mockReconcile).toHaveBeenCalledTimes(1);
    expect(mockComplete).toHaveBeenCalledWith({
      hydrationGoal: 2750,
      reminderPreference: 'enabled',
    });
    expect(screen.getByText(/2,750 ml a day, with gentle reminders/)).toBeTruthy();
  });

  it('remembers a refused permission and still goes on', async () => {
    mockEnable.mockResolvedValue({ granted: false, preferences: {} });
    await open();
    await press('Let’s begin');
    await press('Continue');
    await press('Turn on reminders');
    expect(mockReconcile).not.toHaveBeenCalled();
    expect(mockComplete).toHaveBeenCalledWith({
      hydrationGoal: 2000,
      reminderPreference: 'denied',
    });
    expect(screen.getByText('You’re all set')).toBeTruthy();
  });

  it('skips with the defaults and without reminders', async () => {
    await open();
    await press('Skip');
    expect(mockDisable).toHaveBeenCalledTimes(1);
    expect(mockEnable).not.toHaveBeenCalled();
    expect(mockComplete).toHaveBeenCalledWith({
      hydrationGoal: 2000,
      reminderPreference: 'manual',
    });
  });

  it('keeps the goal someone chose before skipping', async () => {
    await open();
    await press('Let’s begin');
    await act(async () => {
      fireEvent.press(screen.getByRole('radio', { name: /Active/ }));
    });
    await press('Continue');
    await press('Skip');
    expect(mockComplete).toHaveBeenCalledWith({
      hydrationGoal: 2500,
      reminderPreference: 'manual',
    });
  });

  it('tells the widget and the reminders about the goal once it is saved', async () => {
    await open();
    await press('Skip');
    expect(mockRefresh).toHaveBeenCalledWith('goal_changed');
    expect(mockRefresh.mock.invocationCallOrder[0]).toBeGreaterThan(
      mockComplete.mock.invocationCallOrder[0],
    );
  });

  it('logs the first sip once and only when asked', async () => {
    await open();
    await press('Skip');
    expect(mockLog).not.toHaveBeenCalled();
    await press('Take the first sip');
    expect(await screen.findByText('First sip done!')).toBeTruthy();
    expect(mockLog).toHaveBeenCalledTimes(1);
    expect(mockLog).toHaveBeenCalledWith({ amount: 250, source: 'quick_add' });
    expect(screen.queryByRole('button', { name: 'Go back' })).toBeNull();
    await press('Open Today');
    expect(mockReplace).toHaveBeenCalledWith('/');
  });

  it('opens Today without a drink for someone who is not thirsty', async () => {
    await open();
    await press('Skip');
    await press('Maybe later');
    expect(mockLog).not.toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith('/');
  });

  it('says so when the first sip could not be saved', async () => {
    mockLog.mockRejectedValue(new Error('database'));
    await open();
    await press('Skip');
    await press('Take the first sip');
    expect(screen.getByText(/could not be saved/)).toBeTruthy();
    await press('Open Today');
    expect(mockReplace).toHaveBeenCalledWith('/');
  });

  it('goes one step back with the system back gesture', async () => {
    const listen = jest.spyOn(BackHandler, 'addEventListener');
    await open();
    const goBack = () => (listen.mock.calls.at(-1)?.[1] as () => boolean)();
    expect(goBack()).toBe(false);
    await press('Let’s begin');
    await act(async () => {
      expect(goBack()).toBe(true);
    });
    expect(screen.getByText('Meet Mochi')).toBeTruthy();
    listen.mockRestore();
  });

  it('never shows up again after it is finished', async () => {
    mockCompleted = true;
    await open();
    expect(mockReplace).toHaveBeenCalledWith('/');
  });
});
