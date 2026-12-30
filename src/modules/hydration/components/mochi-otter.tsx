import { Canvas, Picture, Skia } from '@shopify/react-native-skia';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useFrameCallback,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';

import { playWaterRippleHaptic } from '@platform/haptics';
import { getMugShape } from '@shared/components/mug-shape';

import { createMochiArt, drawMochi, type MochiArt, type MochiView } from './mochi-art';
import {
  createBurstArt,
  drawBurst,
  getBurstMs,
  isBehind,
  startleMs,
  type BurstArt,
} from './mochi-bursts';
import { useGaze } from './mochi-motion';
import {
  createRig,
  getPose,
  perform,
  restDrop,
  settle,
  settleGapMs,
  type BurstKind,
  type MochiAction,
  type MochiCue,
  type MochiPose,
  type MochiRig,
  type MochiState,
} from './mochi-rig';
import type { Sky } from './mochi-sky';
import type { MochiStage } from './mochi-stage';

type Spark = {
  born: number;
  kind: BurstKind;
  ms: number;
  /** When a guest was startled by something new. */
  startled?: number;
};

/** Room around Mochi for jumps, splashes and confetti, as shares of the size. */
const room = { bottom: 0.1, side: 0.6, top: 0.55 };

type Art = { bursts: BurstArt; otter: MochiArt };
const arts = new Map<number, Art>();
/** Prepared once for every size Mochi appears in. */
const getArt = (size: number) => {
  const known = arts.get(size);
  if (known) return known;
  const scale = (size / 240) * PixelRatio.get();
  const art = { bursts: createBurstArt(Skia, scale), otter: createMochiArt(Skia, scale) };
  arts.set(size, art);
  return art;
};

const record = (
  art: Art,
  state: MochiState,
  view: MochiView,
  sparks: readonly Spark[],
  size: number,
  night: number,
) => {
  'worklet';
  const recorder = Skia.PictureRecorder();
  const u = size / 240;
  const canvas = recorder.beginRecording(
    Skia.XYWHRect(0, 0, size * (1 + room.side * 2), size * (1 + room.top + room.bottom)),
  );
  canvas.translate(size * room.side, size * room.top);
  canvas.scale(u, u);
  const spray = (behind: boolean) => {
    for (const { born, kind, ms, startled } of sparks) {
      const t = (view.now - born) / ms;
      if (t > 0 && t < 1 && isBehind(kind) === behind) {
        // Guests land on the nose, which is lower when Mochi lies on the rock.
        const drop = kind === 'visitor' && view.lying ? restDrop : 0;
        canvas.translate(0, drop);
        const off = startled === undefined ? 0 : (view.now - startled) / startleMs;
        if (off < 1) drawBurst(canvas, art.bursts, kind, t, night > 0.5, off);
        canvas.translate(0, -drop);
      }
    }
  };
  spray(true);
  if (night > 0.02) {
    // Moonlight cools and dims the fur along with the river.
    const tint = Skia.Paint();
    const [r, g, b] = [1 - 0.38 * night, 1 - 0.31 * night, 1 - 0.1 * night];
    tint.setColorFilter(
      Skia.ColorFilter.MakeMatrix([r, 0, 0, 0, 0, 0, g, 0, 0, 0, 0, 0, b, 0, 0, 0, 0, 0, 1, 0]),
    );
    canvas.saveLayer(tint);
    drawMochi(canvas, art.otter, state, view);
    canvas.restore();
  } else {
    drawMochi(canvas, art.otter, state, view);
  }
  spray(false);
  return recorder.finishRecordingAsPicture();
};

const awake: readonly MochiAction[] = ['look', 'wag', 'sniff', 'ears', 'stretch', 'look', 'yawn'];
const calm: readonly MochiAction[] = ['look', 'ears', 'sniff', 'look'];
const pick = <T,>(options: readonly T[]) => options[Math.floor(Math.random() * options.length)];

type OtterProps = {
  /** Something for Mochi to act out once. A new id plays it again. */
  cue?: MochiCue;
  /** The cup in Mochi's paws while no drink is playing. */
  cupMl?: number;
  motion: boolean;
  pose: MochiPose;
  size: number;
  /** The light Mochi stands in. */
  sky?: Sky;
  /** Somewhere to walk. Without it Mochi stays put. */
  stage?: MochiStage;
  /** Light that changes while Mochi moves. It wins over `sky`. */
  timeLapse?: SharedValue<Sky>;
};

/**
 * Mochi is one canvas. Dozens of separate vector views would each have to be laid out,
 * mounted and painted on the main thread whenever a screen opens.
 */
export function MochiOtter({
  cue,
  cupMl = 500,
  motion,
  pose,
  size,
  sky,
  stage,
  timeLapse,
}: OtterProps) {
  const gaze = useGaze();
  const [rig] = useState(createRig);
  const art = getArt(size);
  const night = sky?.night ?? 0;
  const amount = cue?.action === 'drink' ? (cue.amountMl ?? cupMl) : cupMl;
  const look = useMemo(
    () => ({
      cup: getMugShape(amount),
      lying: pose === 'rest',
      night,
      size,
      sleeping: pose === 'sleep',
    }),
    [amount, night, pose, size],
  );
  const [first] = useState(() =>
    record(art, getPose(pose), { ...look, gazeX: 0, gazeY: 0, now: 0 }, [], size, night),
  );
  const picture = useSharedValue(first);
  const clock = useSharedValue(0);
  const drawnAt = useSharedValue(0);
  const busyUntil = useSharedValue(0);
  const sparks = useSharedValue<Spark[]>([]);

  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const busy = useRef(false);
  const played = useRef<string>(undefined);
  const shown = useRef<MochiPose>(undefined);
  const latestPose = useRef(pose);

  const draw = useCallback(
    (now: number) => {
      'worklet';
      picture.set(
        record(
          art,
          readRig(rig),
          { ...look, gazeX: gaze?.x.value ?? 0, gazeY: gaze?.y.value ?? 0, now },
          sparks.value,
          look.size,
          timeLapse?.value.night ?? look.night,
        ),
      );
    },
    [art, gaze, look, picture, rig, sparks, timeLapse],
  );
  const frames = useFrameCallback(({ timeSincePreviousFrame }) => {
    // A long pause elsewhere must not skip Mochi ahead.
    const now = clock.value + Math.min(64, timeSincePreviousFrame ?? 16);
    clock.set(now);
    const lively =
      now < busyUntil.value || (gaze !== null && (gaze.x.value !== 0 || gaze.y.value !== 0));
    // Breathing needs far fewer frames than a jump.
    if (!lively && now - drawnAt.value < 30) return;
    drawnAt.set(now);
    draw(now);
  }, false);
  useEffect(() => {
    frames.setActive(motion);
    return () => frames.setActive(false);
  }, [frames, motion]);
  // Nothing redraws a still Mochi, so do it whenever the look changes.
  useEffect(() => {
    if (!motion) scheduleOnUI(draw, 0);
  }, [draw, motion]);

  const later = useCallback((ms: number, run: () => void) => {
    timers.current.push(setTimeout(run, ms));
  }, []);
  const stop = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    busy.current = false;
  }, []);
  const burst = useCallback(
    (added: readonly { at: number; kind: BurstKind }[], ms: number, fresh: boolean) => {
      const next = added.map(({ at, kind }) => ({ at, kind, ms: getBurstMs(kind) }));
      scheduleOnUI(addSparks, sparks, clock, busyUntil, next, ms, fresh);
    },
    [busyUntil, clock, sparks],
  );
  const play = useCallback(
    (next: Omit<MochiCue, 'id'>, felt: boolean) => {
      stop();
      const walk = next.action === 'walk' ? stage?.go(next.to ?? 0) : stage?.resume();
      if (next.action === 'walk' && !walk) return;
      busy.current = true;
      const show = perform(rig, latestPose.current, next, walk);
      burst(show.bursts, show.duration + settleGapMs + 400, felt);
      if (felt) show.ticks.forEach((at) => later(at, () => void playWaterRippleHaptic()));
      later(show.duration + settleGapMs, () => {
        busy.current = false;
        settle(rig, latestPose.current, 380);
      });
    },
    [burst, later, rig, stage, stop],
  );

  useEffect(() => {
    latestPose.current = pose;
  }, [pose]);

  // A sheet can still be closing when a drink arrives, so a cue waits for motion.
  useEffect(() => {
    if (!motion) return;
    return () => {
      stop();
      sparks.set([]);
      settle(rig, latestPose.current);
    };
  }, [motion, rig, sparks, stop]);
  useEffect(
    () => () => {
      Object.values(rig).forEach(cancelAnimation);
    },
    [rig],
  );
  useEffect(() => {
    if (!motion || !cue || played.current === cue.id) return;
    played.current = cue.id;
    play(cue, true);
  }, [cue, motion, play]);

  useEffect(() => {
    const before = shown.current;
    if (!motion) {
      settle(rig, pose);
      return;
    }
    shown.current = pose;
    if (busy.current || before === pose) return;
    if (pose === 'joy') play({ action: 'cheer' }, false);
    else if (pose === 'hello' && before === undefined) play({ action: 'wave' }, false);
    else {
      settle(rig, pose, 420);
      burst([], 600, false);
    }
  }, [burst, motion, play, pose, rig]);

  // Small habits, walks and visitors, so Mochi never just waits.
  const habit = useRef(0);
  useEffect(() => {
    if (!motion) return;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      timer = setTimeout(
        () => {
          if (pose === 'sleep') burst([{ at: 0, kind: 'zzz' }], 0, false);
          else if (!busy.current) {
            habit.current += 1;
            const turn = habit.current % 6;
            if (pose === 'comfort') play({ action: pick(calm) }, false);
            else if (turn === 5) play({ action: 'visitor' }, false);
            else if (pose === 'rest') play({ action: pick(calm) }, false);
            else if (turn === 2 && stage) {
              play({ action: 'walk', to: stage.side ? 0 : 1 }, false);
            } else if (turn === 3) play({ action: pick(['peer', 'skip']) }, false);
            else play({ action: pick(awake) }, false);
          }
          next();
        },
        pose === 'sleep' ? 3800 : 3200 + Math.random() * 2600,
      );
    };
    next();
    return () => clearTimeout(timer);
  }, [burst, motion, play, pose, stage]);

  return (
    <Animated.View
      collapsable={false}
      ref={gaze?.anchor}
      pointerEvents="none"
      style={{ height: size, width: size }}
    >
      <View
        style={[
          styles.canvas,
          {
            bottom: -size * room.bottom,
            left: -size * room.side,
            right: -size * room.side,
            top: -size * room.top,
          },
        ]}
      >
        <Canvas style={styles.fill}>
          <Picture picture={picture} />
        </Canvas>
      </View>
    </Animated.View>
  );
}

const readRig = (rig: MochiRig) => {
  'worklet';
  const state: Record<string, number> = {};
  for (const name in rig) state[name] = rig[name as keyof MochiRig].value;
  return state as MochiState;
};

const addSparks = (
  sparks: SharedValue<Spark[]>,
  clock: SharedValue<number>,
  busyUntil: SharedValue<number>,
  added: readonly { at: number; kind: BurstKind; ms: number }[],
  busyMs: number,
  /** Drops what has not started yet, for example a finale that was interrupted. */
  fresh: boolean,
) => {
  'worklet';
  const now = clock.value;
  const running = sparks.value
    .filter(({ born, ms }) => now < born + ms && (!fresh || born <= now))
    .map((spark) =>
      fresh && spark.kind === 'visitor' ? { ...spark, startled: spark.startled ?? now } : spark,
    );
  const next = added.map(({ at, kind, ms }) => ({ born: now + at, kind, ms }));
  sparks.set([...running, ...next]);
  busyUntil.set(Math.max(busyUntil.value, now + busyMs, ...next.map(({ born, ms }) => born + ms)));
};

const styles = StyleSheet.create({
  canvas: { position: 'absolute' },
  fill: { flex: 1 },
});
