import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTheme } from 'react-native-paper';
import Animated, {
  Easing,
  FadeInDown,
  FadeInUp,
  ZoomIn,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { logHydration } from '@modules/hydration';
import { MochiOtter } from '@modules/hydration/components/mochi-otter';
import {
  getDrinkMs,
  type MochiCue,
  type MochiGesture,
} from '@modules/hydration/components/mochi-rig';
import {
  MochiBubble,
  MochiTouchable,
  RiverBackdrop,
  useMochiMotion,
} from '@modules/hydration/components/mochi-river';
import { getSky, type Sky } from '@modules/hydration/components/mochi-sky';
import { trackHydrationLogSuccess } from '@modules/hydration/utils/hydration-telemetry';
import {
  disableReminders,
  enableReminders,
  loadReminderPreferences,
  reconcileReminderSchedule,
} from '@modules/reminders/services/reminder-engine';
import { resolveReminderCopy } from '@modules/reminders/utils/reminder-copy';
import { refreshHydrationWidgets } from '@modules/widgets';
import { BrandMark, EnamelMug, IconButton, PrimaryButton } from '@shared/components';
import { Text } from '@shared/components/themed-text';
import { useAppReduceMotion } from '@shared/motion/motion-provider';
import type { AppTheme } from '@shared/theme';
import { useAppDispatch } from '@state/store/hooks';

import { useOnboardingState } from '../hooks/use-onboarding-state';
import type { ReminderPreference } from '../types';
import {
  DEFAULT_HYDRATION_GOAL_ML,
  HYDRATION_GOAL_STEP_ML,
  MAX_HYDRATION_GOAL_ML,
  MIN_HYDRATION_GOAL_ML,
  clampHydrationGoal,
  goalOptions,
} from '../utils/goal-options';

const steps = ['hello', 'goal', 'reminders', 'ready'] as const;
const firstSipMl = 250;
const glideMs = 900;

/** One day by the river: sunrise, noon, sunset and night. */
const skies: readonly Sky[] = [6.4, 12, 18.1, 22].map((hour, index) => {
  const sky = getSky(new Date(2026, 5, 1, Math.floor(hour), (hour % 1) * 60));
  // The moon waits behind the hills until the last step, then stays clear of the controls.
  return { ...sky, moon: index < 3 ? 0 : 0.15 };
});
/** The light between two steps, so the sun really travels. */
const skyAt = (step: number): Sky => {
  'worklet';
  const from = skies[Math.min(skies.length - 1, Math.max(0, Math.floor(step)))];
  const to = skies[Math.min(skies.length - 1, Math.max(0, Math.ceil(step)))];
  const t = step - Math.floor(step);
  const mix = (a: number, b: number) => a + (b - a) * t;
  return {
    day: mix(from.day, to.day),
    golden: mix(from.golden, to.golden),
    moon: mix(from.moon, to.moon),
    night: mix(from.night, to.night),
    sun: mix(from.sun, to.sun),
  };
};

/** Where Mochi sits in each step: across the screen, and how big. */
const places = [
  { scale: 1, x: 0.49 },
  { scale: 0.76, x: 0.32 },
  { scale: 0.84, x: 0.5 },
  { scale: 0.92, x: 0.5 },
] as const;
const arrivals: readonly (Omit<MochiCue, 'id'> | undefined)[] = [
  undefined,
  { action: 'drink', amountMl: firstSipMl },
  { action: 'look' },
  { action: 'party' },
];
let cueCount = 0;
const newCue = (cue: Omit<MochiCue, 'id'>): MochiCue => {
  cueCount += 1;
  return { ...cue, id: `onboarding-${cueCount}` };
};
const format = (ml: number) => ml.toLocaleString('en-US');

export function OnboardingScreen() {
  const { colors, dark } = useTheme<AppTheme>();
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const reduceMotion = useAppReduceMotion();
  const { active, motion } = useMochiMotion();
  const { complete, state } = useOnboardingState();
  const [alreadyDone] = useState(state.onboardingCompleted);

  const [box, setBox] = useState({ height: window.height, width: window.width });
  const [step, setStep] = useState(0);
  const [goal, setGoal] = useState(DEFAULT_HYDRATION_GOAL_ML);
  const [reminders, setReminders] = useState<ReminderPreference>('manual');
  const [asking, setAsking] = useState(false);
  const [sip, setSip] = useState<'waiting' | 'drinking' | 'done' | 'failed'>('waiting');
  const [cue, setCue] = useState<MochiCue>();
  const [content, setContent] = useState(0);
  // The first words arrive once the opening has made room for them.
  const [started, setStarted] = useState(reduceMotion);
  if (active && !started) setStarted(true);

  useEffect(() => {
    if (alreadyDone) router.replace('/');
  }, [alreadyDone]);

  const time = useSharedValue(0);
  const timeLapse = useDerivedValue(() => skyAt(time.value));
  const go = useCallback(
    (to: number) => {
      const days = Math.abs(to - step);
      setStep(to);
      setSip('waiting');
      if (reduceMotion) time.set(to);
      else {
        time.set(
          withTiming(to, { duration: 1100 + days * 500, easing: Easing.inOut(Easing.quad) }),
        );
      }
      const arrival = arrivals[to];
      setCue(newCue(arrival ?? { action: 'wave' }));
    },
    [reduceMotion, step, time],
  );
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step === 0 || sip !== 'waiting' || asking) return asking;
      go(step - 1);
      return true;
    });
    return () => subscription.remove();
  }, [asking, go, sip, step]);

  /** Saved right away, so closing the app here loses nothing. */
  const finish = (reminderPreference: ReminderPreference) => {
    setReminders(reminderPreference);
    complete({ hydrationGoal: goal, reminderPreference });
    // The widget, the watch and the reminders all read the goal from this snapshot.
    void refreshHydrationWidgets('goal_changed');
    go(3);
  };
  const withoutReminders = async () => {
    setAsking(true);
    try {
      await disableReminders(loadReminderPreferences());
    } finally {
      setAsking(false);
      finish('manual');
    }
  };
  const withReminders = async () => {
    setAsking(true);
    let outcome: ReminderPreference = 'manual';
    try {
      const result = await enableReminders(loadReminderPreferences());
      outcome = result.granted ? 'enabled' : 'denied';
      if (result.granted) {
        await reconcileReminderSchedule({
          goalAmount: goal,
          preferences: result.preferences,
          totalAmount: 0,
        });
      }
    } catch {
      outcome = 'manual';
    } finally {
      setAsking(false);
      finish(outcome);
    }
  };
  const drinkTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(drinkTimer.current), []);
  const takeFirstSip = async () => {
    setSip('drinking');
    try {
      const entry = await dispatch(
        logHydration({ amount: firstSipMl, source: 'quick_add' }),
      ).unwrap();
      trackHydrationLogSuccess({
        goalAmount: goal,
        nextTotal: entry.amount,
        previousTotal: 0,
        source: 'quick_add',
      });
      setCue(newCue({ action: 'drink', amountMl: firstSipMl, finale: 'cheer' }));
      drinkTimer.current = setTimeout(() => setSip('done'), motion ? getDrinkMs(firstSipMl) : 0);
    } catch {
      setSip('failed');
    }
  };
  const openToday = () => router.replace('/');

  // The sheet is as tall as its words, so it fits every phone and text size.
  const { height } = box;
  // A sideways phone is too short for that, so there Mochi and the words sit side by side.
  const beside = height < 520 && box.width > height;
  const width = beside ? Math.round(box.width * 0.46) : box.width;
  const bottom = Math.max(insets.bottom, 12) + 12;
  const controls = insets.top + 8 + 48;
  const top = beside
    ? Math.round(height * 0.94)
    : Math.round(Math.max(controls + 96, Math.min(height * 0.66, height - content)));
  const cardTop = controls + 14;
  const base = Math.round(Math.min(width, 560) * 0.72);
  const ceiling = step === 2 ? cardTop + 96 : controls + (step === 0 ? 44 : 4);
  const place = places[step];
  const scale = Math.min(place.scale, Math.max(0.3, (top - ceiling) / base));
  const size = base * scale;
  const feet = top - size * 0.015;
  const glide = { duration: reduceMotion ? 0 : glideMs, easing: Easing.inOut(Easing.cubic) };

  const ground = useAnimatedStyle(() => ({
    transform: [{ translateY: withTiming(beside ? 0 : top, glide) }],
  }));
  const camera = useAnimatedStyle(() => ({
    transform: [{ translateY: withTiming(beside ? 0 : Math.min(0, top - height * 0.64), glide) }],
  }));
  const otter = useAnimatedStyle(() => ({
    transform: [
      { translateX: withTiming(width * place.x - base / 2, glide) },
      { translateY: withTiming(feet - base, glide) },
      { scale: withTiming(scale, glide) },
    ],
  }));

  const still = reduceMotion || !started;
  const bubble =
    step === 0
      ? { left: width * 0.53, message: 'Hi, I’m Mochi!', top: feet - size - 34 }
      : step === 1
        ? {
            left: width * place.x + size * 0.43,
            message: 'Pick what feels good.',
            top: feet - size * 0.98,
          }
        : undefined;
  const onGesture = (action: MochiGesture) => {
    if (sip !== 'drinking') setCue(newCue({ action }));
  };
  const title =
    step === 0
      ? 'Meet Mochi'
      : step === 1
        ? 'How much feels right?'
        : step === 2
          ? 'A gentle nudge'
          : sip === 'done'
            ? 'First sip done!'
            : 'You’re all set';
  const heading = {
    fontSize: step === 0 ? 42 : step === 1 ? 29 : 35,
    lineHeight: step === 0 ? 50 : 42,
  };

  return (
    <View
      onLayout={({ nativeEvent: { layout } }) =>
        setBox({ height: layout.height, width: layout.width })
      }
      style={[styles.fill, { backgroundColor: colors.background }]}
    >
      <StatusBar style={dark || (step === 3 && !beside) ? 'light' : 'dark'} />
      <Animated.View
        style={[styles.scene, { height: beside ? height : height * 0.7, width }, camera]}
      >
        <RiverBackdrop
          motion={motion}
          sky={skies[step]}
          timeLapse={reduceMotion ? undefined : timeLapse}
        />
      </Animated.View>

      <Animated.View style={[styles.otter, otter]}>
        <MochiTouchable
          label={bubble ? `Mochi. ${bubble.message}` : 'Mochi'}
          onGesture={onGesture}
          pose="hello"
          size={base}
        >
          <MochiOtter
            cue={cue}
            cupMl={firstSipMl}
            motion={motion}
            pose="hello"
            size={base}
            sky={skies[step]}
            timeLapse={reduceMotion ? undefined : timeLapse}
          />
        </MochiTouchable>
      </Animated.View>

      {started && bubble && (
        <Animated.View
          entering={still ? undefined : ZoomIn.duration(420).delay(step === 0 ? 650 : 800)}
          key={bubble.message}
          pointerEvents="none"
          style={[
            styles.bubble,
            { left: bubble.left, maxWidth: width - bubble.left - 14, top: bubble.top },
          ]}
        >
          <MochiBubble fontSize={17} message={bubble.message} motion={false} />
        </Animated.View>
      )}
      {step === 2 && (
        <Animated.View
          entering={still ? undefined : FadeInUp.duration(700).delay(500)}
          pointerEvents="none"
          style={[styles.cardPlace, { top: cardTop, width: width - 40 }]}
        >
          <ReminderCard goal={goal} />
        </Animated.View>
      )}

      <Animated.View style={[styles.sheet, { height, left: beside ? width : 0 }, ground]}>
        {!beside && (
          <Svg
            height={34}
            preserveAspectRatio="none"
            style={styles.edge}
            viewBox="0 0 390 34"
            width="100%"
          >
            <Path d="M0 16C70 30 120 30 190 21S320 2 390 14V34H0Z" fill={colors.background} />
          </Svg>
        )}
        <Animated.ScrollView
          alwaysBounceVertical={false}
          onContentSizeChange={(_, tall) => setContent(tall)}
          showsVerticalScrollIndicator={false}
          style={{ backgroundColor: colors.background, maxHeight: beside ? height : height - top }}
          contentContainerStyle={[
            styles.words,
            { paddingBottom: bottom },
            beside && {
              justifyContent: 'center',
              minHeight: height,
              paddingRight: 24 + insets.right,
              paddingTop: controls + 8,
            },
          ]}
        >
          {started && (
            <View key={step} style={styles.step}>
              <Rise index={0} still={still} style={styles.action}>
                <Text
                  accessibilityLiveRegion="polite"
                  accessibilityRole="header"
                  style={[styles.title, heading, { color: colors.onSurface }]}
                >
                  {title}
                </Text>
              </Rise>
              {step === 0 && (
                <>
                  <Line index={1} still={still}>
                    Your calm little companion for drinking water, one sip at a time.
                  </Line>
                  <Rise index={2} still={still} style={styles.action}>
                    <PrimaryButton label="Let’s begin" onPress={() => go(1)} style={styles.cta} />
                  </Rise>
                  <Line index={3} small still={still}>
                    No account needed. Works offline.
                  </Line>
                </>
              )}
              {step === 1 && (
                <GoalStep
                  goal={goal}
                  onChange={(next) => {
                    setGoal(next);
                    if (next !== goal) setCue(newCue({ action: next > goal ? 'cheer' : 'nod' }));
                  }}
                  onNext={() => go(2)}
                  still={still}
                />
              )}
              {step === 2 && (
                <>
                  <Line index={1} still={still}>
                    Quiet reminders during your day. Snooze or pause them anytime.
                  </Line>
                  <Rise index={2} still={still} style={styles.action}>
                    <PrimaryButton
                      disabled={asking}
                      label={asking ? 'One moment…' : 'Turn on reminders'}
                      onPress={() => void withReminders()}
                      style={styles.cta}
                    />
                  </Rise>
                  <Rise index={3} still={still}>
                    <QuietButton
                      disabled={asking}
                      label="Not now"
                      onPress={() => void withoutReminders()}
                    />
                  </Rise>
                </>
              )}
              {step === 3 && (
                <>
                  <Line index={1} still={still}>
                    {sip === 'done'
                      ? `${firstSipMl} of ${format(goal)} ml. Mochi is proud of you.`
                      : sip === 'failed'
                        ? 'That sip could not be saved. You can add it on Today.'
                        : `${format(goal)} ml a day, ${
                            reminders === 'enabled'
                              ? 'with gentle reminders'
                              : 'no reminders for now'
                          }. Water nearby? Take a small mug with Mochi.`}
                  </Line>
                  <Rise index={2} still={still} style={styles.action}>
                    <SipBar
                      filled={sip === 'drinking' || sip === 'done'}
                      goal={goal}
                      still={reduceMotion}
                    />
                  </Rise>
                  <Rise index={3} still={still} style={styles.action}>
                    {sip === 'done' || sip === 'failed' ? (
                      <PrimaryButton label="Open Today" onPress={openToday} style={styles.cta} />
                    ) : (
                      <PrimaryButton
                        accessibilityHint={`Logs ${firstSipMl} milliliters`}
                        disabled={sip === 'drinking'}
                        label={sip === 'drinking' ? 'Glug, glug…' : 'Take the first sip'}
                        onPress={() => void takeFirstSip()}
                        style={styles.cta}
                      />
                    )}
                  </Rise>
                  {sip === 'waiting' && (
                    <Rise index={4} still={still}>
                      <QuietButton label="Maybe later" onPress={openToday} />
                    </Rise>
                  )}
                </>
              )}
            </View>
          )}
        </Animated.ScrollView>
      </Animated.View>

      <View
        pointerEvents="box-none"
        style={[
          styles.controls,
          {
            left: Math.max(20, insets.left),
            right: Math.max(20, insets.right),
            top: insets.top + 8,
          },
        ]}
      >
        <View style={styles.side}>
          {step > 0 && sip === 'waiting' && (
            <IconButton
              accessibilityLabel="Go back"
              disabled={asking}
              icon="back"
              onPress={() => go(step - 1)}
              style={styles.round}
            />
          )}
        </View>
        <View
          accessibilityLabel={`Step ${step + 1} of ${steps.length}`}
          accessibilityRole="progressbar"
          accessible
          style={styles.dots}
        >
          {steps.map((name, index) => (
            <Dot key={name} current={index === step} passed={index <= step} still={reduceMotion} />
          ))}
        </View>
        <View style={[styles.side, styles.end]}>
          {step < 3 && (
            <Pressable
              accessibilityHint={`Uses ${format(goal)} milliliters a day and no reminders`}
              accessibilityRole="button"
              disabled={asking}
              onPress={() => void withoutReminders()}
              style={({ pressed }) => [
                styles.skip,
                { backgroundColor: colors.background, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Text
                maxFontSizeMultiplier={1.4}
                numberOfLines={1}
                style={[styles.skipLabel, { color: colors.primary }]}
              >
                Skip
              </Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

/** Words and buttons come up one after another. */
function Rise({
  children,
  index,
  still,
  style,
}: {
  children: ReactNode;
  index: number;
  still: boolean;
  style?: object;
}) {
  return (
    <Animated.View
      entering={
        still
          ? undefined
          : FadeInDown.duration(560)
              .delay(180 + index * 90)
              .easing(Easing.out(Easing.cubic))
      }
      style={style}
    >
      {children}
    </Animated.View>
  );
}

function Line({
  children,
  index,
  small = false,
  still,
}: {
  children: ReactNode;
  index: number;
  small?: boolean;
  still: boolean;
}) {
  const { colors } = useTheme<AppTheme>();
  return (
    <Rise index={index} still={still} style={styles.action}>
      <Text style={[small ? styles.small : styles.line, { color: colors.onSurfaceVariant }]}>
        {children}
      </Text>
    </Rise>
  );
}

function QuietButton({
  disabled = false,
  label,
  onPress,
}: {
  disabled?: boolean;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme<AppTheme>();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.quiet, { opacity: pressed || disabled ? 0.55 : 1 }]}
    >
      <Text style={[styles.quietLabel, { color: colors.primary }]}>{label}</Text>
    </Pressable>
  );
}

function Dot({ current, passed, still }: { current: boolean; passed: boolean; still: boolean }) {
  const style = useAnimatedStyle(() => ({
    width: withTiming(current ? 26 : 8, { duration: still ? 0 : 450 }),
  }));
  return <Animated.View style={[styles.dot, { opacity: passed ? 1 : 0.5 }, style]} />;
}

function GoalStep({
  goal,
  onChange,
  onNext,
  still,
}: {
  goal: number;
  onChange: (goal: number) => void;
  onNext: () => void;
  still: boolean;
}) {
  const { colors } = useTheme<AppTheme>();
  const shown = useCountUp(goal, still);
  const mugs = useMemo(() => Array.from({ length: Math.round(goal / 250) }, (_, i) => i), [goal]);
  const stepper = (label: string, sign: '−' | '+', next: number) => (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled: next === goal }}
      disabled={next === goal}
      onPress={() => onChange(next)}
      style={({ pressed }) => [
        styles.stepper,
        {
          backgroundColor: colors.surface,
          borderColor: colors.outline,
          opacity: next === goal ? 0.4 : 1,
          transform: [{ scale: pressed ? 0.94 : 1 }],
        },
      ]}
    >
      <Text allowFontScaling={false} style={[styles.sign, { color: colors.primary }]}>
        {sign}
      </Text>
    </Pressable>
  );
  return (
    <>
      <Rise index={1} still={still} style={styles.amount}>
        {stepper('Less water', '−', clampHydrationGoal(goal - HYDRATION_GOAL_STEP_ML))}
        <View
          accessibilityLabel={`${format(goal)} milliliters a day`}
          accessibilityLiveRegion="polite"
          accessibilityValue={{ max: MAX_HYDRATION_GOAL_ML, min: MIN_HYDRATION_GOAL_ML, now: goal }}
          accessible
          style={styles.number}
        >
          <Text maxFontSizeMultiplier={1.2} style={[styles.goal, { color: colors.onSurface }]}>
            {format(shown)}
          </Text>
          <Text style={[styles.unit, { color: colors.onSurfaceVariant }]}>ml a day</Text>
        </View>
        {stepper('More water', '+', clampHydrationGoal(goal + HYDRATION_GOAL_STEP_ML))}
      </Rise>
      <Rise index={2} still={still}>
        <View
          accessibilityLabel={`${mugs.length} mugs of 250 milliliters`}
          accessibilityRole="image"
          accessible
          style={styles.mugs}
        >
          {mugs.map((mug) => (
            <PopMug key={mug} still={still} />
          ))}
        </View>
      </Rise>
      <Rise index={3} still={still} style={styles.options}>
        {goalOptions.map(({ amountMl, id, label }) => {
          const chosen = goal === amountMl;
          return (
            <Pressable
              accessibilityLabel={`${label}, ${format(amountMl)} milliliters a day`}
              accessibilityRole="radio"
              accessibilityState={{ checked: chosen }}
              key={id}
              onPress={() => onChange(amountMl)}
              style={({ pressed }) => [
                styles.option,
                {
                  backgroundColor: chosen ? colors.primaryContainer : colors.surface,
                  borderColor: chosen ? colors.primary : colors.outline,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Text
                maxFontSizeMultiplier={1.3}
                numberOfLines={1}
                style={[styles.optionLabel, { color: colors.onSurface }]}
              >
                {label}
              </Text>
              <Text
                maxFontSizeMultiplier={1.3}
                style={[styles.optionMl, { color: colors.onSurfaceVariant }]}
              >
                {format(amountMl)} ml
              </Text>
            </Pressable>
          );
        })}
      </Rise>
      <Rise index={4} still={still} style={styles.action}>
        <PrimaryButton label="Continue" onPress={onNext} style={styles.cta} />
      </Rise>
      <Line index={5} small still={still}>
        A starting point, not medical advice.{'\n'}You can change it anytime.
      </Line>
    </>
  );
}

function PopMug({ still }: { still: boolean }) {
  const size = useSharedValue(still ? 1 : 0.4);
  useEffect(() => {
    size.set(withTiming(1, { duration: still ? 0 : 280, easing: Easing.out(Easing.back(2)) }));
  }, [size, still]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: size.value }] }));
  return (
    <Animated.View style={style}>
      <EnamelMug amountMl={250} size={24} />
    </Animated.View>
  );
}

/** Rolls to the new number instead of jumping. */
function useCountUp(value: number, still: boolean) {
  const [shown, setShown] = useState(value);
  const latest = useRef(value);
  useEffect(() => {
    const from = latest.current;
    if (from === value) return;
    let frame = 0;
    const began = Date.now();
    const run = () => {
      const t = still ? 1 : Math.min(1, (Date.now() - began) / 420);
      const next = from + (value - from) * (1 - (1 - t) ** 3);
      latest.current = t === 1 ? value : Math.round(next / 10) * 10;
      setShown(latest.current);
      if (t < 1) frame = requestAnimationFrame(run);
    };
    frame = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame);
  }, [still, value]);
  return shown;
}

/** What a reminder will look like, with the goal just chosen. */
function ReminderCard({ goal }: { goal: number }) {
  const { colors } = useTheme<AppTheme>();
  const { message, title } = resolveReminderCopy('time_for_sip');
  return (
    <View
      accessibilityLabel={`A reminder looks like this. ${title}. ${message}`}
      accessible
      style={[styles.card, { backgroundColor: colors.surface }]}
    >
      <View style={styles.cardRow}>
        <BrandMark size={42} />
        <View style={styles.cardWords}>
          <Text
            maxFontSizeMultiplier={1.2}
            numberOfLines={1}
            style={[styles.cardTitle, { color: colors.onSurface }]}
          >
            {title}
          </Text>
          <Text
            maxFontSizeMultiplier={1.2}
            numberOfLines={1}
            style={[styles.cardText, { color: colors.onSurfaceVariant }]}
          >
            {format(goal / 2)} of {format(goal)} ml. {message}
          </Text>
        </View>
      </View>
      <View style={styles.cardRow}>
        {[true, true, false, false].map((full, index) => (
          <View key={index} style={[styles.quarter, { opacity: full ? 1 : 0.25 }]} />
        ))}
        <EnamelMug size={24} />
      </View>
    </View>
  );
}

function SipBar({ filled, goal, still }: { filled: boolean; goal: number; still: boolean }) {
  const { colors } = useTheme<AppTheme>();
  const share = Math.min(1, firstSipMl / goal);
  const level = useSharedValue(0);
  useEffect(() => {
    level.set(
      withTiming(filled ? share : 0, {
        duration: still ? 0 : 1700,
        easing: Easing.inOut(Easing.cubic),
      }),
    );
  }, [filled, level, share, still]);
  const fill = useAnimatedStyle(() => ({ width: `${level.value * 100}%` }));
  return (
    <View
      accessibilityLabel={`${filled ? firstSipMl : 0} of ${format(goal)} milliliters`}
      accessible
      style={[styles.bar, { backgroundColor: colors.surfaceVariant }]}
    >
      <Animated.View style={[styles.barFill, fill]} />
    </View>
  );
}

const styles = StyleSheet.create({
  action: { alignSelf: 'stretch' },
  amount: {
    alignItems: 'center',
    alignSelf: 'stretch',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  bar: { borderRadius: 8, height: 16, overflow: 'hidden' },
  barFill: { backgroundColor: '#5098aa', borderRadius: 8, height: '100%' },
  bubble: { position: 'absolute', transformOrigin: 'left bottom' },
  card: {
    borderRadius: 26,
    elevation: 6,
    gap: 12,
    maxWidth: 420,
    padding: 16,
    shadowColor: '#233f2d',
    shadowOffset: { height: 8, width: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    width: '100%',
  },
  cardPlace: { alignItems: 'center', left: 20, position: 'absolute' },
  cardRow: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  cardText: { fontSize: 14, fontWeight: '600', lineHeight: 20 },
  cardTitle: { fontSize: 17, fontWeight: '800', lineHeight: 23 },
  cardWords: { flex: 1, marginLeft: 6 },
  controls: {
    alignItems: 'center',
    flexDirection: 'row',
    height: 48,
    justifyContent: 'space-between',
    position: 'absolute',
  },
  cta: { alignSelf: 'stretch', borderRadius: 29, minHeight: 58 },
  dot: { backgroundColor: '#fffaf0', borderRadius: 4, height: 8 },
  dots: {
    alignItems: 'center',
    backgroundColor: 'rgba(35, 63, 45, 0.5)',
    borderRadius: 14,
    flexDirection: 'row',
    gap: 7,
    height: 28,
    paddingHorizontal: 12,
  },
  edge: { position: 'absolute', top: -33 },
  end: { alignItems: 'flex-end' },
  fill: { flex: 1, overflow: 'hidden' },
  goal: { fontSize: 56, fontWeight: '900', letterSpacing: -1.4, lineHeight: 62 },
  line: { fontSize: 17, fontWeight: '600', lineHeight: 25, textAlign: 'center' },
  mugs: {
    alignContent: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
    maxWidth: 312,
    minHeight: 60,
  },
  number: { alignItems: 'center', flexShrink: 1 },
  option: {
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 2,
    flex: 1,
    justifyContent: 'center',
    minHeight: 62,
    paddingVertical: 6,
  },
  optionLabel: { fontSize: 16, fontWeight: '800', lineHeight: 21 },
  optionMl: { fontSize: 14, fontWeight: '700', lineHeight: 19 },
  options: { alignSelf: 'stretch', flexDirection: 'row', gap: 10 },
  otter: { left: 0, position: 'absolute', top: 0, transformOrigin: 'center bottom' },
  quarter: { backgroundColor: '#2f8fae', borderRadius: 4, flex: 1, height: 8 },
  quiet: { justifyContent: 'center', minHeight: 48, paddingHorizontal: 24 },
  quietLabel: { fontSize: 17, fontWeight: '800' },
  round: { borderRadius: 24 },
  scene: { left: 0, overflow: 'hidden', position: 'absolute', top: 0 },
  sheet: { left: 0, position: 'absolute', right: 0, top: 0 },
  side: { minWidth: 76 },
  sign: { fontSize: 30, fontWeight: '800', lineHeight: 36 },
  skip: { borderRadius: 24, justifyContent: 'center', minHeight: 48, paddingHorizontal: 18 },
  skipLabel: { fontSize: 16, fontWeight: '800' },
  small: { fontSize: 14, fontWeight: '600', lineHeight: 20, textAlign: 'center' },
  step: { alignItems: 'center', alignSelf: 'center', gap: 14, maxWidth: 460, width: '100%' },
  stepper: {
    alignItems: 'center',
    borderRadius: 28,
    borderWidth: 2,
    height: 56,
    justifyContent: 'center',
    width: 56,
  },
  title: { fontWeight: '900', letterSpacing: -0.6, textAlign: 'center' },
  unit: { fontSize: 16, fontWeight: '700', lineHeight: 22 },
  words: { paddingHorizontal: 24, paddingTop: 12 },
});
