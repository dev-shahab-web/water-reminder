import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTheme } from 'react-native-paper';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Text } from '@shared/components/themed-text';
import { useAppReduceMotion } from '@shared/motion/motion-provider';
import type { AppTheme } from '@shared/theme';

import { MochiOtter } from './mochi-otter';
import type { Sky } from './mochi-sky';

const icon = require('../../../../assets/mochi/opening-icon.webp');

/** Must match the expo-splash-screen colors and image width in app.json. */
export const openingColors = { dark: '#1B2850', light: '#FFD9A0' } as const;
const iconSize = 192;

const daylight: Sky = { day: 0, golden: 1, moon: 0, night: 0, sun: 0 };
const moonlight: Sky = { day: 0, golden: 0, moon: 0, night: 1, sun: 1 };
const looks = {
  dark: {
    disc: '#f6efd0',
    waves: [
      ['#3a6f9f', '#a9cdec'],
      ['#28557f', '#4a82b0'],
      ['#173a5e', '#2f6391'],
    ],
  },
  light: {
    disc: '#fff0c9',
    waves: [
      ['#4fb3c4', '#d8f3f0'],
      ['#2f8fa6', '#63b9c8'],
      ['#1d6d84', '#2f8fa6'],
    ],
  },
} as const;
/** Where each wave comes to rest, as a share of the screen, and how long one drift takes. */
const waves = [
  { drift: 11000, rest: 0.557 },
  { drift: 8000, rest: 0.626 },
  { drift: 14000, rest: 0.7 },
] as const;
const stars = [
  [0.13, 0.14, 4],
  [0.3, 0.23, 3],
  [0.25, 0.09, 3],
  [0.46, 0.13, 4],
  [0.87, 0.29, 3],
  [0.1, 0.31, 3],
  [0.53, 0.07, 3],
  [0.9, 0.1, 4],
] as const;

// Milliseconds at full length.
const mochiAt = 900;
const endAt = 2900;
const leaveMs = 280;

/** How far one part of the opening is, from 0 to 1. */
const part = (time: number, from: number, ms: number) => {
  'worklet';
  return Math.min(1, Math.max(0, (time - from) / ms));
};
const settleDown = (t: number) => {
  'worklet';
  return 1 - (1 - t) ** 3;
};
/** Rises a little too far and sinks back. */
const popUp = (t: number) => {
  'worklet';
  return 1 + 2.3 * (t - 1) ** 3 + 1.3 * (t - 1) ** 2;
};

type OpeningProps = {
  /** The system's splash screen shows the same colors, so it can go now. */
  onCovered: () => void;
  onDone: () => void;
  /** What is behind it shows from here on. */
  onLeave: () => void;
  /** 1 is the full welcome, smaller is quicker. */
  pace: number;
  scheme: keyof typeof openingColors;
};

/** The icon turns into sunrise, the river rises, and Mochi pops up to say hello. */
export function MochiOpening({ onCovered, onDone, onLeave, pace, scheme }: OpeningProps) {
  const { app } = useTheme<AppTheme>();
  const reduceMotion = useAppReduceMotion();
  const { height, width } = useWindowDimensions();
  const [awake, setAwake] = useState(false);
  const time = useSharedValue(0);
  const leaving = useSharedValue(0);
  const left = useRef(false);
  const calls = useRef({ onCovered, onDone, onLeave });
  const look = looks[scheme];
  const size = Math.round(Math.min(width, 560, height * 0.7) * (pace < 1 ? 0.57 : 0.72));

  useEffect(() => {
    calls.current = { onCovered, onDone, onLeave };
  }, [onCovered, onDone, onLeave]);

  const goodbye = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Only the end of the opening itself may stop this one, or it stays on top of the app.
  useEffect(() => () => clearTimeout(goodbye.current), []);
  const leave = useCallback(() => {
    if (left.current) return;
    left.current = true;
    calls.current.onLeave();
    leaving.set(withTiming(1, { duration: leaveMs, easing: Easing.out(Easing.quad) }));
    goodbye.current = setTimeout(() => calls.current.onDone(), leaveMs + 20);
  }, [leaving]);

  useEffect(() => {
    const pending: ReturnType<typeof setTimeout>[] = [];
    // Two frames, so this picture is really there before the system's one goes.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        calls.current.onCovered();
        if (reduceMotion) {
          leave();
          return;
        }
        time.set(withTiming(endAt, { duration: endAt * pace, easing: Easing.linear }));
        pending.push(
          setTimeout(() => setAwake(true), mochiAt * pace),
          setTimeout(leave, endAt * pace),
        );
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      pending.forEach(clearTimeout);
      cancelAnimation(time);
    };
  }, [leave, pace, reduceMotion, time]);

  const all = useAnimatedStyle(() => ({ opacity: 1 - leaving.value }));
  const badge = useAnimatedStyle(() => {
    const gone = part(time.value, 350, 450);
    return { opacity: 1 - gone, transform: [{ scale: 1 + gone * gone * 0.5 }] };
  });
  const disc = useAnimatedStyle(() => {
    const shown = settleDown(part(time.value, 350, 850));
    return { opacity: shown, transform: [{ scale: 0.5 + shown * 0.5 }] };
  });
  const otter = useAnimatedStyle(() => ({
    transform: [
      { translateY: (1 - popUp(part(time.value, mochiAt, 1000))) * (height * 0.43 + size * 0.2) },
    ],
  }));
  const words = useAnimatedStyle(() => {
    const shown = settleDown(part(time.value, 1250, 650));
    return { opacity: shown, transform: [{ translateY: (1 - shown) * 26 }] };
  });
  const moon = scheme === 'dark';
  const round = moon ? 84 : size * 0.87;

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { backgroundColor: openingColors[scheme] }, all]}
    >
      <StatusBar style={moon ? 'light' : 'dark'} />
      {!reduceMotion && (
        <>
          {moon &&
            stars.map(([x, y, dot]) => (
              <View
                key={x}
                style={[styles.star, { height: dot, left: width * x, top: height * y, width: dot }]}
              />
            ))}
          <Animated.View
            style={[
              styles.disc,
              {
                backgroundColor: look.disc,
                height: round,
                left: (moon ? width * 0.71 : width / 2) - round / 2,
                top: height * (moon ? 0.2 : 0.434) - round / 2,
                width: round,
              },
              disc,
            ]}
          />
        </>
      )}
      <View style={[StyleSheet.absoluteFill, styles.middle]}>
        <Animated.View style={badge}>
          <Image accessible={false} fadeDuration={0} source={icon} style={styles.icon} />
        </Animated.View>
      </View>
      {!reduceMotion && (
        <>
          <Animated.View
            style={[
              styles.otter,
              { left: (width - size) / 2, top: height * 0.575 - size * 0.8 },
              otter,
            ]}
          >
            <MochiOtter motion={awake} pose="hello" size={size} sky={moon ? moonlight : daylight} />
          </Animated.View>
          {waves.map(({ drift, rest }, index) => (
            <Wave
              colors={look.waves[index]}
              drift={drift}
              height={height}
              index={index}
              key={rest}
              rest={rest}
              time={time}
              width={width}
            />
          ))}
          <Animated.View style={[styles.words, { top: height * 0.752 }, words]}>
            <Text
              allowFontScaling={false}
              style={[
                styles.name,
                app.presentation.fontsReady
                  ? { fontFamily: 'WR-Rounded-Bold' }
                  : { fontWeight: '900' },
              ]}
            >
              Water Reminder
            </Text>
            <Text
              allowFontScaling={false}
              style={[
                styles.line,
                app.presentation.fontsReady
                  ? { fontFamily: 'WR-Rounded-Semibold' }
                  : { fontWeight: '700' },
              ]}
            >
              A sip with Mochi
            </Text>
          </Animated.View>
        </>
      )}
      {/* Nobody has to wait for it. */}
      <Pressable accessible={false} onPress={leave} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

const crest =
  'M0 18Q48.75 0 97.5 16T195 16T292.5 16T390 18Q438.75 0 487.5 16T585 16T682.5 16T780 18';

/** One sheet of water, twice as wide as the screen so it can drift without an end. */
function Wave({
  colors: [water, foam],
  drift,
  height,
  index,
  rest,
  time,
  width,
}: {
  colors: readonly [string, string];
  drift: number;
  height: number;
  index: number;
  rest: number;
  time: SharedValue<number>;
  width: number;
}) {
  const flow = useSharedValue(0);
  useEffect(() => {
    flow.set(withRepeat(withTiming(1, { duration: drift, easing: Easing.linear }), -1));
    return () => cancelAnimation(flow);
  }, [drift, flow]);
  const style = useAnimatedStyle(() => {
    const risen = settleDown(part(time.value, 450 + index * 130, 1000));
    return {
      transform: [
        { translateX: -flow.value * width },
        { translateY: (1 - risen) * height * (1.06 - rest) },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        styles.wave,
        { height: height * (1 - rest), top: height * rest, width: width * 2 },
        style,
      ]}
    >
      <Svg height={38} preserveAspectRatio="none" viewBox="0 0 780 38" width={width * 2}>
        <Path d={`${crest}V38H0Z`} fill={water} />
        <Path d={crest} fill="none" stroke={foam} strokeWidth={4} />
      </Svg>
      <View style={[styles.water, { backgroundColor: water }]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  disc: { borderRadius: 999, position: 'absolute' },
  icon: { height: iconSize, width: iconSize },
  line: { color: '#e3f4f2', fontSize: 20, lineHeight: 28 },
  middle: { alignItems: 'center', justifyContent: 'center' },
  name: { color: '#fffaf0', fontSize: 40, lineHeight: 50 },
  otter: { position: 'absolute' },
  star: { backgroundColor: '#f6efd0', borderRadius: 2, position: 'absolute' },
  // Overlaps the crest by a pixel, so no line shows between the two.
  water: { flex: 1, marginTop: -1 },
  wave: { left: 0, position: 'absolute' },
  words: { alignItems: 'center', left: 0, position: 'absolute', right: 0 },
});
