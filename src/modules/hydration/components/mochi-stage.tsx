import { useCallback, useMemo, useRef, useState } from 'react';
import {
  cancelAnimation,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { getSteps, getWalkMs, stroll, walkDelayMs, type MochiWalk } from './mochi-rig';

export type Ripple = { at: number; x: number; y: number };
export type MochiStage = {
  /** How far back on the rock Mochi stands. */
  depth: SharedValue<number>;
  /** Sets off for a place and says how many steps it takes. */
  go: (to: number) => MochiWalk | undefined;
  /** 0 is the left end of the rock, 1 the right end. */
  place: SharedValue<number>;
  /** Interrupted on the way: the steps that are still left. */
  resume: () => MochiWalk | undefined;
  /** A ring on the water, for example where someone tapped. */
  ripple: SharedValue<Ripple>;
  /** The end of the rock Mochi is at, or walking to. */
  side: 0 | 1;
};

/** The flat rock Mochi can walk along. `travel` is its length in layout units. */
export function useMochiStage(travel: number, size: number): MochiStage {
  const place = useSharedValue(0);
  const depth = useSharedValue(0);
  const ripple = useSharedValue<Ripple>({ at: -1, x: 0, y: 0 });
  const [side, setSide] = useState<0 | 1>(0);
  const goal = useRef(0);
  const trip = useRef<MochiWalk & { began: number }>(undefined);

  const go = useCallback(
    (to: number) => {
      if (travel < size * 0.3 || goal.current === to) return undefined;
      const direction = to > goal.current ? 1 : -1;
      const steps = getSteps((Math.abs(to - goal.current) * travel) / (size * 0.12));
      goal.current = to;
      const way = { duration: getWalkMs(steps), easing: stroll };
      cancelAnimation(place);
      place.set(withDelay(walkDelayMs, withTiming(to, way)));
      // Not always along the very same line.
      depth.set(withDelay(walkDelayMs, withTiming(Math.random() * 0.8, way)));
      setSide(to > 0.5 ? 1 : 0);
      trip.current = { began: Date.now() + walkDelayMs, direction, steps };
      return { direction, steps };
    },
    [depth, place, size, travel],
  );
  const resume = useCallback(() => {
    if (!trip.current) return undefined;
    const { began, direction, steps } = trip.current;
    const t = Math.max(0, Date.now() - began) / getWalkMs(steps);
    trip.current = undefined;
    if (t >= 1) return undefined;
    const left = getSteps(steps * (0.5 + 0.5 * Math.cos(t * Math.PI)));
    cancelAnimation(place);
    place.set(
      withDelay(
        walkDelayMs,
        withTiming(goal.current, { duration: getWalkMs(left), easing: stroll }),
      ),
    );
    trip.current = { began: Date.now() + walkDelayMs, direction, steps: left };
    return { direction, steps: left };
  }, [place]);
  return useMemo(
    () => ({ depth, go, place, resume, ripple, side }),
    [depth, go, place, resume, ripple, side],
  );
}
