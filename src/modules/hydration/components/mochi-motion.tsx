import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  measure,
  useAnimatedRef,
  useSharedValue,
  withTiming,
  withSpring,
  type AnimatedRef,
  type SharedValue,
} from 'react-native-reanimated';

type Gaze = { anchor: AnimatedRef<View>; x: SharedValue<number>; y: SharedValue<number> };
const GazeContext = createContext<Gaze | null>(null);
export const useGaze = () => useContext(GazeContext);

/** Modals sit outside the screen's touch stream, so Mochi looks straight ahead there. */
export function StillGaze({ children }: { children: ReactNode }) {
  return <GazeContext.Provider value={null}>{children}</GazeContext.Provider>;
}

export function FollowTouch({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const anchor = useAnimatedRef<View>();
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const value = useMemo(() => ({ anchor, x, y }), [anchor, x, y]);
  useEffect(() => {
    if (!enabled) {
      cancelAnimation(x);
      cancelAnimation(y);
      x.set(0);
      y.set(0);
    }
  }, [enabled, x, y]);
  // Observe the touch stream without activating a pan recognizer or taking over
  // the ScrollView, chat button, or cup presses.
  const gesture = useMemo(() => {
    const aim = (px: number, py: number) => {
      'worklet';
      const rect = measure(anchor);
      if (!rect || !rect.width) return;
      const dx = (px - rect.pageX - rect.width * 0.5) / rect.width;
      const dy = (py - rect.pageY - rect.height * 0.3) / rect.height;
      const divisor = Math.max(0.45, Math.sqrt(dx * dx + dy * dy));
      x.set(withSpring(dx / divisor, { stiffness: 440, damping: 36, mass: 0.7 }));
      y.set(withSpring(dy / divisor, { stiffness: 440, damping: 36, mass: 0.7 }));
    };
    return Gesture.Manual()
      .enabled(enabled)
      .shouldCancelWhenOutside(false)
      .onTouchesDown((e) => {
        const touch = e.allTouches[0];
        if (touch) aim(touch.absoluteX, touch.absoluteY);
      })
      .onTouchesMove((e) => {
        const touch = e.allTouches[0];
        if (touch) aim(touch.absoluteX, touch.absoluteY);
      })
      .onTouchesUp((_, manager) => {
        manager.fail();
      })
      .onFinalize(() => {
        x.set(withTiming(0, { duration: 360 }));
        y.set(withTiming(0, { duration: 360 }));
      });
  }, [anchor, enabled, x, y]);
  return (
    <GazeContext.Provider value={value}>
      <GestureDetector gesture={gesture}>
        <Animated.View collapsable={false} style={styles.root}>
          {children}
        </Animated.View>
      </GestureDetector>
    </GazeContext.Provider>
  );
}
const styles = StyleSheet.create({ root: { flex: 1 } });
