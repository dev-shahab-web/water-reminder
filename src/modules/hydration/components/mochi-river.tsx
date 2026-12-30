import {
  Canvas,
  Picture,
  Skia,
  TileMode,
  loadData,
  type SkPicture,
} from '@shopify/react-native-skia';
import { useIsFocused } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  AppState,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { useTheme } from 'react-native-paper';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';
import { scheduleOnUI } from 'react-native-worklets';

import { Text } from '@shared/components/themed-text';
import { shouldUseContinuousMotion } from '@shared/motion/motion-preferences';
import { useAppReduceMotion } from '@shared/motion/motion-provider';
import { useOpeningCovers } from '@shared/motion/opening';
import type { AppTheme } from '@shared/theme';

import { gestureAt, type MochiGesture, type MochiPose } from './mochi-rig';
import { useSky, type Sky } from './mochi-sky';
import type { MochiStage, Ripple } from './mochi-stage';
import { createRiverArt, drawRiver, getCrop, type RiverArt, type RiverImages } from './river-art';

/** Mochi rests whenever the screen, window or app is not in front. */
export function useMochiMotion(visible = true) {
  const isFocused = useIsFocused();
  const reduceMotion = useAppReduceMotion();
  const covered = useOpeningCovers();
  const [appState, setAppState] = useState(AppState.currentState);
  const [windowFocused, setWindowFocused] = useState(true);
  useEffect(() => {
    const subscriptions = [
      AppState.addEventListener('change', setAppState),
      AppState.addEventListener('blur', () => setWindowFocused(false)),
      AppState.addEventListener('focus', () => setWindowFocused(true)),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);
  return {
    active: !covered && isFocused && appState === 'active',
    motion:
      !covered &&
      visible &&
      windowFocused &&
      shouldUseContinuousMotion({ appState, isScreenFocused: isFocused, reduceMotion }),
  };
}

type Motion = ReturnType<typeof useMochiMotion>;
const MotionContext = createContext<Motion>({ active: false, motion: false });
export const useMotion = () => useContext(MotionContext);

/**
 * Tells Mochi and the river when their screen is in front. Only they listen, so changing tabs
 * does not draw the rest of both screens again.
 */
export function MochiMotion({ children, visible }: { children: ReactNode; visible: boolean }) {
  const { active, motion } = useMochiMotion(visible);
  const [awake, setAwake] = useState(false);
  useEffect(() => {
    // The screen shows first and starts to move right after.
    const timer = setTimeout(() => setAwake(active), active ? 80 : 0);
    return () => clearTimeout(timer);
  }, [active]);
  const value = useMemo(
    () => ({ active: active && awake, motion: motion && awake }),
    [active, awake, motion],
  );
  return <MotionContext.Provider value={value}>{children}</MotionContext.Provider>;
}

/** Reports when the illustrated header has scrolled away, without rendering on every event. */
export function useHeroVisibility() {
  const [visible, setVisible] = useState(true);
  const bottom = useRef(Number.POSITIVE_INFINITY);
  const offset = useRef(0);
  const update = useCallback(() => setVisible(offset.current < bottom.current), []);
  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { y, height } = event.nativeEvent.layout;
      bottom.current = y + height;
      update();
    },
    [update],
  );
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = event.nativeEvent.contentOffset.y;
      update();
    },
    [update],
  );
  return { onLayout, onScroll, visible };
}

let images: Promise<RiverImages | null> | undefined;
let river: RiverArt | null = null;
/** Decoded once and shared by every screen. */
const loadRiver = async () => {
  images ??= Promise.all(
    [
      require('../../../../assets/mochi/river.webp'),
      require('../../../../assets/mochi/river-mask.webp'),
      require('../../../../assets/mochi/river-sky.webp'),
    ].map((source) => loadData(source, (data) => Skia.Image.MakeImageFromEncoded(data))),
  ).then(([art, mask, sky]) => (art && mask && sky ? { art, mask, sky } : null));
  const ready = await images;
  river ??= ready && createRiverArt(Skia, ready);
  return river;
};

/** Calm water needs no more than this. */
const frameMs = 32;

/**
 * The living river: leaves in the breeze, a slow current, and the light of this hour.
 * `statusBar` is the height of the clock area, which gets a soft veil to stay readable.
 */
export function RiverBackdrop({
  motion = false,
  ripple,
  sky,
  statusBar = 0,
  timeLapse,
}: {
  motion?: boolean;
  ripple?: SharedValue<Ripple>;
  sky?: Sky;
  statusBar?: number;
  /** Light that changes while the river moves. It wins over `sky`. */
  timeLapse?: SharedValue<Sky>;
}) {
  const { colors, dark } = useTheme<AppTheme>();
  const [box, setBox] = useState({ height: 0, width: 0 });
  const [art, setArt] = useState(river);
  const now = useSky(sky === undefined);
  const light = sky ?? now;
  const { height, width } = box;
  useEffect(() => {
    let mounted = true;
    loadRiver()
      .then((ready) => {
        if (mounted) setArt(ready);
      })
      // The plain color underneath is a fine river too.
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, []);

  const crop = useMemo(() => getCrop(Math.max(1, width), Math.max(1, height)), [height, width]);
  const veil = useMemo(() => {
    if (!statusBar) return null;
    const paint = Skia.Paint();
    paint.setShader(
      Skia.Shader.MakeLinearGradient(
        { x: 0, y: 0 },
        { x: 0, y: statusBar * 1.5 },
        ['d9', '99', '00'].map((alpha) => Skia.Color(toHex(colors.background) + alpha)),
        [0, 0.55, 1],
        TileMode.Clamp,
      ),
    );
    return paint;
  }, [colors.background, statusBar]);
  const time = useSharedValue(20);
  const waited = useSharedValue(0);
  // A canvas needs something to show from its first frame on.
  const [blank] = useState(emptyPicture);
  const picture = useSharedValue(blank);
  const draw = useCallback(() => {
    'worklet';
    if (!art || !width || !height) return;
    picture.set(
      drawRiver(Skia, art, crop, {
        dim: dark ? 0.78 : 1,
        height,
        ripple: ripple?.value ?? { at: -1, x: 0, y: 0 },
        sky: timeLapse?.value ?? light,
        time: time.value,
        veil,
        veilHeight: statusBar * 1.5,
        width,
      }),
    );
  }, [art, crop, dark, height, light, picture, ripple, statusBar, time, timeLapse, veil, width]);
  const frames = useFrameCallback(({ timeSincePreviousFrame }) => {
    const since = waited.value + Math.min(64, timeSincePreviousFrame ?? 16);
    waited.set(since < frameMs ? since : 0);
    if (since < frameMs) return;
    const now = time.value + since / 1000;
    time.set(now);
    // A tap says where; the river says when.
    if (ripple?.value.at === 0) ripple.set({ ...ripple.value, at: now });
    draw();
  }, false);
  useEffect(() => {
    frames.setActive(motion);
    return () => frames.setActive(false);
  }, [frames, motion]);
  useEffect(() => {
    scheduleOnUI(draw);
  }, [draw]);

  // The wrapper covers the parent's padding too. A percentage height would not.
  return (
    <View
      onLayout={({ nativeEvent }) => {
        const next = nativeEvent.layout;
        setBox((current) =>
          current.height === next.height && current.width === next.width
            ? current
            : { height: next.height, width: next.width },
        );
      }}
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: light.night > 0.5 ? '#1d2a4c' : '#8fb9c0', overflow: 'hidden' },
      ]}
    >
      {art && width > 0 && (
        // An opaque canvas is the cheapest one to keep moving, but rounded cards cannot clip it.
        <Canvas opaque={ripple !== undefined} style={StyleSheet.absoluteFill}>
          <Picture picture={picture} />
        </Canvas>
      )}
    </View>
  );
}

const emptyPicture = (): SkPicture => {
  const recorder = Skia.PictureRecorder();
  recorder.beginRecording(Skia.XYWHRect(0, 0, 1, 1));
  return recorder.finishRecordingAsPicture();
};
const toHex = (color: string) => (/^#[0-9a-f]{6}$/i.test(color) ? color : '#f6f0e0');

/** Flowered bank that melts the river into the surface below it. */
export function MochiShore({ color, height = 43 }: { color?: string; height?: number }) {
  const { colors } = useTheme<AppTheme>();
  return (
    <Svg
      pointerEvents="none"
      width="100%"
      height={height}
      style={{ position: 'absolute', bottom: -1 }}
      viewBox="0 0 400 43"
      preserveAspectRatio="none"
    >
      <Path
        d="M0 9 Q55 26 134 21 T272 14 Q356 0 400 12 V43 H0Z"
        fill={color ?? colors.background}
      />
      {[18, 361, 383].map((x, i) => (
        <G key={x} transform={`translate(${x} ${i === 1 ? 16 : 9})`}>
          <Path d="M0 19 Q-11 17 -13 10 Q-5 9 0 19 Q1 12 11 11 Q9 19 0 19" fill="#81a052" />
          {[0, 60, 120].map((angle) => (
            <Ellipse key={angle} rx="4" ry="10" transform={`rotate(${angle})`} fill="#fffdf2" />
          ))}
          <Circle r="3.6" fill="#eda034" />
        </G>
      ))}
    </Svg>
  );
}

export function MochiBubble({
  children,
  fontSize = 18,
  message,
  motion,
  right = false,
  style,
}: {
  children?: ReactNode;
  fontSize?: number;
  message: string;
  motion: boolean;
  /** Mochi is on the right, so the corner points there. */
  right?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Animated.View
      key={message}
      entering={motion ? FadeIn.duration(180) : undefined}
      style={[styles.bubble, right ? styles.fromRight : styles.fromLeft, style]}
    >
      <Text accessibilityLiveRegion="polite" style={[styles.speech, { fontSize }]}>
        {message}
      </Text>
      {children}
    </Animated.View>
  );
}

/** Carries Mochi along the rock. */
export function MochiPlace({
  children,
  size,
  stage,
  travel,
}: {
  children: ReactNode;
  size: number;
  stage: MochiStage;
  travel: number;
}) {
  const { depth, place } = stage;
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: place.value * travel },
      { translateY: -depth.value * size * 0.05 },
      { scale: 1 - depth.value * 0.08 },
    ],
  }));
  // Celebrations fly over the speech bubble.
  return <Animated.View style={[styles.place, style]}>{children}</Animated.View>;
}

/** Keeps the words on the free side of the rock, and quiet while Mochi walks past. */
export function BubblePlace({
  children,
  shift,
  stage,
  style,
}: {
  children: ReactNode;
  /** How far the bubble moves over when Mochi is on the right. */
  shift: number;
  stage: MochiStage;
  style?: StyleProp<ViewStyle>;
}) {
  const { place } = stage;
  const moving = useAnimatedStyle(() => {
    const near = Math.abs(place.value * 2 - 1);
    return {
      opacity: Math.min(1, Math.max(0, near * 5 - 4)),
      transform: [{ translateX: place.value > 0.5 ? -shift : 0 }],
    };
  });
  return <Animated.View style={[style, moving]}>{children}</Animated.View>;
}

/** The water behind Mochi. A tap makes a ring and tells which side it was on. */
export function RiverTouch({
  onTouch,
  ripple,
}: {
  onTouch: (x: number) => void;
  ripple: SharedValue<Ripple>;
}) {
  return (
    <Pressable
      accessible={false}
      importantForAccessibility="no"
      onPress={({ nativeEvent: { locationX, locationY } }) => {
        ripple.set({ at: 0, x: locationX, y: locationY });
        onTouch(locationX);
      }}
      style={StyleSheet.absoluteFill}
    />
  );
}

/**
 * Where you touch Mochi matters: a tap boops, tickles or high-fives, holding on is a hug and
 * stroking the head is a pat. Other drags only move Mochi's gaze.
 */
export function MochiTouchable({
  children,
  label,
  onGesture,
  pose,
  size,
}: {
  children: ReactNode;
  label: string;
  onGesture: (gesture: MochiGesture) => void;
  pose: MochiPose;
  size: number;
}) {
  const touch = useRef<{
    drag: boolean;
    pageX: number;
    pageY: number;
    stroke: number;
    x: number;
    y: number;
  }>(null);
  return (
    <Pressable
      accessibilityActions={[
        { label: 'Pat Mochi', name: 'pat' },
        { label: 'Hug Mochi', name: 'hug' },
      ]}
      accessibilityHint="Tap to play, hold for a hug"
      accessibilityLabel={label}
      accessibilityRole="button"
      delayLongPress={420}
      onAccessibilityAction={({ nativeEvent }) =>
        onGesture(nativeEvent.actionName === 'hug' ? 'hug' : 'pat')
      }
      onLongPress={() => {
        if (touch.current?.drag) return;
        if (touch.current) touch.current.drag = true;
        onGesture('hug');
      }}
      onPress={() => {
        // Accessibility services press without a touch.
        const start = touch.current;
        touch.current = null;
        if (!start) onGesture('boop');
        else if (!start.drag) {
          onGesture(gestureAt((start.x / size) * 240, (start.y / size) * 240, pose));
        }
      }}
      onTouchMove={({ nativeEvent: e }) => {
        const start = touch.current;
        if (!start) return;
        const moved = Math.abs(e.pageX - start.pageX);
        if (Math.hypot(moved, e.pageY - start.pageY) > 10) start.drag = true;
        if (!start.drag || start.y > size * (pose === 'rest' ? 0.7 : 0.45)) return;
        start.stroke += moved;
        start.pageX = e.pageX;
        if (start.stroke > size * 0.2) {
          // Keep stroking for another one, after Mochi has enjoyed this.
          start.stroke = -size * 1.2;
          onGesture('pat');
        }
      }}
      onTouchStart={({ nativeEvent: e }) => {
        touch.current = {
          drag: false,
          pageX: e.pageX,
          pageY: e.pageY,
          stroke: 0,
          x: e.locationX,
          y: e.locationY,
        };
      }}
      style={{ height: size, width: size }}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bubble: {
    padding: 13,
    borderRadius: 21,
    backgroundColor: '#fff7e4',
  },
  fromLeft: { borderBottomLeftRadius: 4 },
  fromRight: { borderBottomRightRadius: 4 },
  place: { zIndex: 1 },
  speech: { color: '#27482b', fontWeight: '800', textAlign: 'center' },
});
