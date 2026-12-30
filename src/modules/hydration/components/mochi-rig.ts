import {
  Easing,
  cancelAnimation,
  makeMutable,
  withSequence,
  withTiming,
  type EasingFunction,
  type EasingFunctionFactory,
  type SharedValue,
} from 'react-native-reanimated';

import { getMugShape } from '@shared/components/mug-shape';

export type MochiPose = 'hello' | 'joy' | 'sip' | 'comfort' | 'rest' | 'sleep';
/** Things a person can do to Mochi. */
export type MochiGesture = 'boop' | 'pat' | 'tickle' | 'highFive' | 'hug';
export type MochiAction =
  | MochiGesture
  | 'drink'
  | 'wave'
  | 'cheer'
  | 'leap'
  | 'party'
  | 'nod'
  | 'yawn'
  | 'look'
  | 'ears'
  | 'wag'
  | 'sniff'
  | 'stretch'
  | 'peer'
  | 'skip'
  | 'visitor'
  | 'walk';
export type MochiFinale = 'cheer' | 'leap' | 'party';
export type MochiCue = {
  action: MochiAction;
  amountMl?: number;
  finale?: MochiFinale;
  id: string;
  /** Where to walk: 0 is the left end of the rock, 1 the right end. */
  to?: number;
};
/** Steps left on the way, taken while doing something else if need be. */
export type MochiWalk = { direction: number; steps: number };
export type BurstKind =
  | 'hearts'
  | 'stars'
  | 'splash'
  | 'confetti'
  | 'drips'
  | 'puff'
  | 'plop'
  | 'zzz'
  | 'clap'
  | 'visitor';

export const mouths = { smile: 0, closed: 1, round: 2, laugh: 3 } as const;

/** Where every moving part rests. Units are the 240-unit artboard, degrees, or 0 to 1. */
const rest = {
  blush: 0,
  brow: 0,
  /** Eyes on the tip of the nose. */
  cross: 0,
  cupPop: 1,
  cupTurn: 0,
  cupX: 0,
  cupY: 0,
  ears: 0,
  /** Turned to walk left (-1) or right (1). */
  facing: 0,
  glanceX: 0,
  glanceY: 0,
  gulp: 0,
  headTurn: 0,
  hop: 0,
  kick: 0,
  leftFree: 0,
  leftX: 14,
  leftY: 92,
  level: 1,
  lids: 0,
  lift: 0,
  mouth: mouths.smile as number,
  near: 0,
  nod: 0,
  nose: 0,
  /** How much of a full step the feet take. */
  pace: 0,
  rightFree: 0,
  rightX: 226,
  rightY: 92,
  squash: 0,
  /** Sitting (0) or up on both feet (1). */
  stand: 0,
  /** Steps taken, one per foot. */
  stride: 0,
  sway: 0,
  tail: 0,
  tilt: 0,
};
type Channel = keyof typeof rest;
/** Every channel at one moment. */
export type MochiState = Record<Channel, number>;
export type MochiRig = Record<Channel, SharedValue<number>>;
const channels = Object.keys(rest) as Channel[];

export const createRig = () =>
  Object.fromEntries(
    channels.map((name) => [name, makeMutable(rest[name])]),
  ) as unknown as MochiRig;

type Step = readonly [value: number, ms: number, easing?: EasingFunction | EasingFunctionFactory];
const soft = Easing.inOut(Easing.cubic);
const out = Easing.out(Easing.cubic);
const spring = Easing.out(Easing.back(1.8));
const rise = Easing.out(Easing.quad);
const fall = Easing.in(Easing.quad);
/** Sets off and slows down gently. The feet and the distance covered share it. */
export const stroll = Easing.inOut(Easing.sin);

/** What the body does for each expression while nothing else is happening. */
export const poseTargets = (pose: MochiPose): Partial<Record<Channel, number>> =>
  pose === 'comfort'
    ? { brow: 1, headTurn: -6, mouth: mouths.closed }
    : pose === 'sleep'
      ? { headTurn: 5, lids: 1, mouth: mouths.closed }
      : pose === 'rest'
        ? { mouth: mouths.closed }
        : pose === 'joy'
          ? { blush: 0.6, headTurn: 4 }
          : { headTurn: -2 };

export const getPose = (pose: MochiPose): MochiState => ({ ...rest, ...poseTargets(pose) });

export const settle = (rig: MochiRig, pose: MochiPose, ms = 0) => {
  const targets = poseTargets(pose);
  channels.forEach((name) => {
    const value = targets[name] ?? rest[name];
    cancelAnimation(rig[name]);
    // Expressions switch; everything else eases home.
    if (ms === 0 || name === 'mouth') rig[name].set(value);
    else rig[name].set(withTiming(value, { duration: ms, easing: out }));
  });
};

export type Performance = {
  bursts: readonly { at: number; kind: BurstKind }[];
  duration: number;
  /** Moments worth a light tap in the hand. */
  ticks: readonly number[];
};

/**
 * Everything is written at a brisk pace and played back at this one, so a single number
 * decides how calmly Mochi moves.
 */
const tempo = 1.34;
const paced = (ms: number) => Math.round(ms * tempo);
/** What the otter waits after a performance before easing home. */
export const settleGapMs = paced(300);

/** One unhurried waddle, foot to foot. */
const stepMs = 330;
const turnMs = 240;
const minSteps = 2;
/** Even, so Mochi always ends on both feet. */
export const getSteps = (distance: number) => Math.max(minSteps, Math.round(distance / 2) * 2);
export const getWalkMs = (steps: number) => paced(steps * stepMs);
export const walkDelayMs = paced(turnMs);
const maxSteps = 10;

/** Drinks last as long as the cup is big. */
const drinkMs = (amountMl: number) => 820 + getMugShape(amountMl).sips * 560 + 260 + 440;
export const getDrinkMs = (amountMl: number) => paced(drinkMs(amountMl));
/** When the first swallow starts. */
export const firstSipMs = paced(820);
const finaleMs: Record<MochiFinale, number> = { cheer: 1500, leap: 1900, party: 3300 };
export const getCueMs = ({ action, amountMl = 0, finale }: Omit<MochiCue, 'id'>) =>
  paced(
    action === 'drink'
      ? drinkMs(amountMl) + (finale ? finaleMs[finale] : 0)
      : action === 'walk'
        ? turnMs * 2 + maxSteps * stepMs
        : action === 'visitor'
          ? 5300
          : 1800,
  );

/**
 * Plays an action by scheduling every channel up front, so it runs entirely on the UI thread.
 * Channels an action does not mention ease back to the pose first.
 */
export const perform = (
  rig: MochiRig,
  pose: MochiPose,
  { action, amountMl = 500, finale }: Omit<MochiCue, 'id'>,
  walk?: MochiWalk,
): Performance => {
  settle(rig, pose, 220);
  const home = getPose(pose);
  const tracks = new Map<Channel, Step[]>();
  const clock = new Map<Channel, number>();
  const bursts: { at: number; kind: BurstKind }[] = [];
  const ticks: number[] = [];

  /** Adds steps to a channel, starting at an absolute time. */
  const at = (time: number, name: Channel, ...steps: Step[]) => {
    const track = tracks.get(name) ?? [];
    const now = clock.get(name) ?? 0;
    const last = track.length ? track[track.length - 1][0] : home[name];
    if (time > now) track.push([last, time - now]);
    track.push(...steps);
    tracks.set(name, track);
    clock.set(name, Math.max(now, time) + steps.reduce((sum, step) => sum + step[1], 0));
  };
  const face = (time: number, mouth: number) => at(time, 'mouth', [mouth, 1]);

  const wag = (time: number, times: number) => {
    for (let i = 0; i < times; i += 1) at(i ? 0 : time, 'tail', [13, 110], [-9, 130]);
    at(0, 'tail', [0, 160]);
  };
  const wiggleEars = (time: number) => at(time, 'ears', [1, 80], [-0.5, 90], [0.9, 80], [0, 160]);
  const jump = (time: number, height: number) => {
    at(time, 'squash', [1, 140, soft], [-0.7, 100], [0, 180], [0.9, 90, out], [0, 200, soft]);
    at(time + 130, 'hop', [-height, 220, rise], [0, 210, fall]);
    at(time + 130, 'kick', [1, 160], [0, 260]);
    ticks.push(time + 560);
  };
  // Bigger mugs are held further out, so they never cover an eye.
  const aside = 48 + getMugShape(amountMl).top;
  /** Toasts with the cup in one paw and throws the other paw up. */
  const armsUp = (time: number, hold: number) => {
    at(time, 'cupX', [aside, 230, spring], [aside, hold], [0, 280, soft]);
    at(time, 'cupY', [-116, 230, spring], [-116, hold], [0, 280, soft]);
    at(time, 'cupTurn', [10, 230], [-6, hold / 2], [10, hold / 2], [0, 280]);
    at(time, 'leftFree', [1, 230, spring], [1, hold], [0, 280, soft]);
  };

  const celebrate = (kind: MochiFinale, start: number) => {
    at(start, 'blush', [1, 160]);
    if (kind === 'cheer') {
      armsUp(start, 520);
      jump(start + 60, 14);
      at(start, 'lids', [1, 120], [1, 620], [0, 140]);
      bursts.push({ at: start + 180, kind: 'stars' });
      wag(start + 300, 3);
      return finaleMs.cheer;
    }
    if (kind === 'leap') {
      armsUp(start + 60, 900);
      face(start, mouths.laugh);
      jump(start, 44);
      jump(start + 780, 18);
      at(start + 60, 'lids', [1, 120], [1, 1200], [0, 140]);
      bursts.push({ at: start + 60, kind: 'splash' }, { at: start + 240, kind: 'stars' });
      wag(start + 700, 4);
      face(start + 1650, home.mouth);
      return finaleMs.leap;
    }
    armsUp(start + 60, 2300);
    face(start, mouths.laugh);
    [0, 780, 1560].forEach((offset, index) => {
      jump(start + offset, index === 0 ? 46 : 34);
      bursts.push({ at: start + offset + 60, kind: 'splash' });
    });
    at(start + 60, 'lids', [1, 120], [1, 2500], [0, 160]);
    at(start, 'sway', [0, 200], [5, 390], [-5, 780], [5, 780], [0, 390]);
    bursts.push(
      { at: start + 120, kind: 'confetti' },
      { at: start + 1500, kind: 'confetti' },
      { at: start + 2300, kind: 'hearts' },
    );
    wag(start + 400, 9);
    face(start + 3000, home.mouth);
    return finaleMs.party;
  };

  let duration = 1800;
  if (walk) {
    // Up on both feet, a look where to go, then foot after foot.
    const { direction, steps } = walk;
    const walkMs = steps * stepMs;
    at(0, 'stand', [1, turnMs, soft], [1, walkMs], [0, turnMs + 60, soft]);
    at(0, 'facing', [direction, turnMs, soft], [direction, walkMs - 80], [0, turnMs + 80, soft]);
    at(60, 'pace', [1, turnMs - 60, soft], [1, walkMs - 200], [0, 200, soft]);
    at(turnMs, 'stride', [steps, walkMs, stroll], [0, 1]);
    for (let i = 1; i <= steps; i += 2) at(turnMs + i * stepMs, 'tail', [6, 160], [-3, 160]);
    at(0, 'tail', [0, 200]);
  }
  switch (action) {
    case 'drink': {
      const { sips } = getMugShape(amountMl);
      // A fresh, full cup lands in both paws.
      at(0, 'cupPop', [0.55, 1], [1.12, 170, out], [1, 130]);
      at(0, 'level', [1, 1]);
      at(60, 'glanceY', [1, 120], [1, 300], [0, 160]);
      bursts.push({ at: 60, kind: 'plop' });
      face(330, mouths.round);
      at(300, 'lift', [1, 520, soft]);
      at(420, 'nod', [4, 400, soft]);
      at(640, 'lids', [1, 180]);
      let time = 820;
      for (let sip = 1; sip <= sips; sip += 1) {
        const done = sip / sips;
        const breather = sips > 2 && sip === Math.ceil(sips / 2);
        // The cup tips further as it empties, and the chin comes up with it.
        at(time, 'tilt', [0.28 + 0.72 * done, 220, soft]);
        at(time, 'nod', [4 - 11 * done, 220, soft]);
        at(time + 60, 'level', [1 - done, 260]);
        // Cheeks fill, then the swallow travels down into the scarf.
        at(time + 60, 'gulp', [1, 190, out], [0, 210, soft]);
        at(time + 250, 'squash', [0.32, 110, out], [0, 170, soft]);
        ticks.push(time + 250);
        if (breather) {
          at(time + 400, 'tilt', [0.12, 130]);
          at(time + 400, 'lids', [0, 90], [0, 60], [1, 90]);
        }
        time += 560;
      }
      bursts.push({ at: time + 420, kind: 'drips' });
      time += 260;
      at(time, 'tilt', [0, 300, soft]);
      at(time, 'lift', [0, 440, soft]);
      at(time, 'nod', [0, 360, soft]);
      at(time + 160, 'lids', [0, 160]);
      face(time + 130, mouths.laugh);
      at(time + 160, 'blush', [1, 200]);
      bursts.push({ at: time + 260, kind: 'puff' });
      wiggleEars(time + 240);
      time += 440;
      face(time + 260, home.mouth);
      duration = time + (finale ? celebrate(finale, time) : 0);
      // Tops the cup up again, ready for next time.
      at(duration - 260, 'level', [1, 260]);
      break;
    }
    case 'cheer':
    case 'leap':
    case 'party':
      duration = celebrate(action, 0);
      break;
    case 'wave':
      at(0, 'rightFree', [1, 260, spring], [1, 1130], [0, 300, soft]);
      at(250, 'rightX', [238, 150], [214, 190], [238, 190], [214, 190], [238, 190], [226, 150]);
      at(250, 'rightY', [96, 150], [82, 190], [96, 190], [82, 190], [96, 190], [92, 150]);
      at(0, 'cupX', [-7, 260, soft], [-7, 1130], [0, 300, soft]);
      at(0, 'headTurn', [7, 280, soft], [7, 1100], [home.headTurn, 320, soft]);
      wag(200, 5);
      break;
    case 'highFive':
      at(0, 'rightFree', [1, 170, spring], [1, 520], [0, 280, soft]);
      at(0, 'rightX', [212, 170], [220, 90], [214, 160]);
      at(0, 'rightY', [88, 170], [74, 90], [86, 160]);
      at(170, 'near', [0.6, 90, out], [0, 260, soft]);
      at(120, 'lids', [1, 80], [1, 420], [0, 120]);
      at(0, 'cupX', [-7, 170], [-7, 520], [0, 280]);
      bursts.push({ at: 170, kind: 'clap' });
      ticks.push(170);
      jump(260, 12);
      duration = 1050;
      break;
    case 'boop':
      at(0, 'nose', [1, 70, out], [0, 420, Easing.out(Easing.elastic(1.6))]);
      at(0, 'nod', [-5, 90, out], [0, 340, spring]);
      at(0, 'lids', [1, 60], [1, 130], [0, 110]);
      face(0, mouths.round);
      face(420, mouths.smile);
      at(120, 'blush', [1, 160], [1, 600], [home.blush, 300]);
      wiggleEars(180);
      ticks.push(10);
      duration = 1100;
      break;
    case 'pat':
      at(0, 'lids', [1, 140], [1, 800], [0, 160]);
      at(0, 'nod', [5, 180], [1, 180], [5, 180], [1, 180], [0, 160]);
      at(0, 'blush', [1, 200], [1, 900], [home.blush, 300]);
      at(0, 'ears', [-0.8, 160], [-0.8, 700], [0, 200]);
      bursts.push({ at: 80, kind: 'hearts' });
      ticks.push(60, 360);
      wag(300, 4);
      duration = 1400;
      break;
    case 'tickle':
      face(0, mouths.laugh);
      at(0, 'lids', [1, 90], [1, 1050], [0, 140]);
      at(0, 'blush', [1, 160], [1, 1000], [home.blush, 260]);
      for (let i = 0; i < 5; i += 1) {
        at(0, 'sway', [4, 90], [-4, 110]);
        at(0, 'kick', [1, 90], [-1, 110]);
      }
      at(0, 'sway', [0, 140]);
      at(0, 'kick', [0, 140]);
      at(40, 'leftFree', [0.75, 160, spring], [0.75, 720], [0, 240, soft]);
      at(40, 'leftX', [26, 160], [10, 180], [26, 180], [10, 180], [14, 180]);
      ticks.push(40, 240, 440, 640);
      face(1180, home.mouth);
      duration = 1400;
      break;
    case 'hug':
      at(0, 'cupY', [24, 260, soft], [24, 1500], [0, 320, soft]);
      at(0, 'rightFree', [1, 300, soft], [1, 1450], [0, 320, soft]);
      at(0, 'leftFree', [1, 300, soft], [1, 1450], [0, 320, soft]);
      at(0, 'rightX', [240, 300, soft], [240, 220], [152, 340, soft], [152, 900]);
      at(0, 'rightY', [112, 300, soft], [112, 220], [150, 340, soft], [150, 900]);
      at(0, 'leftX', [0, 300, soft], [0, 220], [88, 340, soft], [88, 900]);
      at(0, 'leftY', [112, 300, soft], [112, 220], [150, 340, soft], [150, 900]);
      at(420, 'near', [1, 380, soft], [1, 760], [0, 380, soft]);
      at(480, 'lids', [1, 200], [1, 900], [0, 180]);
      at(480, 'sway', [3, 260], [-3, 420], [0, 260]);
      at(300, 'blush', [1, 300], [1, 1000], [home.blush, 300]);
      bursts.push({ at: 760, kind: 'hearts' }, { at: 1250, kind: 'hearts' });
      ticks.push(720);
      duration = 2100;
      break;
    case 'nod':
      at(0, 'nod', [7, 160], [-2, 170], [7, 160], [0, 200]);
      duration = 800;
      break;
    case 'yawn':
      face(120, mouths.laugh);
      at(80, 'lids', [1, 260], [1, 900], [0.4, 180], [0, 200]);
      at(0, 'nod', [-7, 420, soft], [-7, 640], [0, 380, soft]);
      at(120, 'rightFree', [1, 340, soft], [1, 760], [0, 360, soft]);
      at(0, 'rightX', [146, 120], [146, 1400]);
      at(0, 'rightY', [112, 120], [112, 1400]);
      face(1180, home.mouth);
      break;
    case 'look':
      at(0, 'glanceX', [-1, 260, soft], [-1, 520], [1, 420, soft], [1, 560], [0, 280, soft]);
      at(
        120,
        'headTurn',
        [-6, 260, soft],
        [-6, 520],
        [6, 420, soft],
        [6, 460],
        [home.headTurn, 280],
      );
      duration = 2100;
      break;
    case 'sniff':
      at(0, 'glanceY', [1, 220, soft], [1, 1000], [0, 240, soft]);
      at(0, 'nod', [7, 300, soft], [5, 200], [7, 200], [5, 200], [0, 320, soft]);
      at(300, 'nose', [0.4, 100], [0, 120], [0.4, 100], [0, 140]);
      at(300, 'lift', [0.14, 300, soft], [0.14, 400], [0, 300, soft]);
      duration = 1500;
      break;
    case 'wag':
      wag(0, 5);
      at(100, 'headTurn', [5, 260, soft], [5, 600], [home.headTurn, 300, soft]);
      duration = 1400;
      break;
    case 'walk':
      duration = walk ? turnMs * 2 + walk.steps * stepMs : 300;
      at(0, 'glanceX', [walk?.direction ?? 0, 260, soft], [walk?.direction ?? 0, 500], [0, 300]);
      break;
    case 'skip':
      // A little hop just because.
      at(0, 'stand', [1, 260, soft], [1, 1250], [0, 280, soft]);
      at(0, 'glanceY', [-0.6, 260, soft], [-0.6, 900], [0, 260, soft]);
      face(300, mouths.laugh);
      jump(320, 24);
      jump(1000, 15);
      at(320, 'lids', [0, 60], [1, 160], [1, 260], [0, 160]);
      wag(1400, 2);
      face(1800, home.mouth);
      duration = 2100;
      break;
    case 'peer':
      // Something moved in the water.
      at(0, 'stand', [1, 300, soft], [1, 1700], [0, 320, soft]);
      at(0, 'facing', [0.8, 340, soft], [0.8, 1600], [0, 340, soft]);
      at(120, 'sway', [4, 480, soft], [4, 1200], [0, 420, soft]);
      at(120, 'nod', [6, 420, soft], [4, 380, soft], [7, 380, soft], [0, 420, soft]);
      at(100, 'glanceY', [0.9, 300, soft], [0.9, 1400], [0, 260, soft]);
      face(700, mouths.round);
      face(1500, home.mouth);
      wiggleEars(720);
      wag(1200, 3);
      duration = 2500;
      break;
    case 'stretch':
      face(420, mouths.laugh);
      at(0, 'stand', [1, 420, soft], [1, 1300], [0, 420, soft]);
      at(120, 'squash', [-0.8, 620, soft], [-0.8, 620], [0.3, 320, soft], [0, 260, soft]);
      at(120, 'rightFree', [1, 520, soft], [1, 900], [0, 460, soft]);
      at(0, 'rightX', [222, 640, soft], [220, 900], [226, 420]);
      at(0, 'rightY', [84, 640, soft], [80, 900], [92, 420]);
      at(260, 'lids', [1, 360, soft], [1, 860], [0, 260]);
      at(200, 'nod', [-6, 520, soft], [-6, 760], [0, 420, soft]);
      face(1560, home.mouth);
      duration = 2300;
      break;
    case 'visitor':
      // Mochi holds very still while the guest sits on the nose.
      bursts.push({ at: 0, kind: 'visitor' });
      at(150, 'glanceX', [1, 380, soft], [0.8, 700], [0, 640, soft]);
      at(150, 'glanceY', [-0.9, 380, soft], [-0.7, 700], [0.9, 640, soft], [0.9, 1500]);
      at(0, 'glanceY', [-0.9, 520, soft], [-0.9, 500], [0, 340, soft]);
      at(150, 'headTurn', [6, 500, soft], [4, 700], [home.headTurn, 600, soft]);
      at(1500, 'cross', [0.75, 420, soft], [0.75, 1450], [0, 340, soft]);
      face(700, mouths.round);
      face(1900, mouths.closed);
      at(2300, 'nose', [0.35, 120], [0, 160], [0.35, 120], [0, 160]);
      at(1700, 'blush', [1, 400], [1, 1600], [home.blush, 500]);
      at(3650, 'glanceX', [-0.9, 420, soft], [-0.9, 700], [0, 420, soft]);
      face(3700, mouths.laugh);
      wag(3800, 4);
      face(4900, home.mouth);
      duration = 5300;
      break;
    case 'ears':
      wiggleEars(0);
      duration = 500;
      break;
  }

  if (walk) duration = Math.max(duration, turnMs * 2 + 80 + walk.steps * stepMs);

  tracks.forEach((steps, name) => {
    // Anything left away from home eases back once its last step ends.
    const end = steps[steps.length - 1][0];
    const timeline: readonly Step[] =
      end === home[name]
        ? steps
        : [
            ...steps,
            [end, Math.max(1, duration - (clock.get(name) ?? 0))],
            // Mouths swap; easing between them would flash the ones in between.
            [home[name], name === 'mouth' ? 1 : 260, soft],
          ];
    rig[name].set(
      withSequence(
        ...timeline.map(([value, ms, easing]) =>
          withTiming(value, { duration: Math.max(1, ms * tempo), easing: easing ?? soft }),
        ),
      ),
    );
  });
  return {
    bursts: bursts.map(({ at: time, kind }) => ({ at: paced(time), kind })),
    duration: paced(duration),
    ticks: ticks.map(paced),
  };
};

/** How far the head drops when Mochi lies on the rock. */
export const restDrop = 62;

/** Turns a touch on the 240-unit artboard into what it means to Mochi. */
export const gestureAt = (x: number, y: number, pose: MochiPose): MochiGesture => {
  const top = pose === 'rest' ? restDrop : 0;
  if (y < top + 50) return 'pat';
  if (pose !== 'rest') {
    if (y > 92 && x > 168) return 'highFive';
    if (y > 128) return 'tickle';
  }
  return 'boop';
};

const replies: Record<MochiGesture, readonly string[]> = {
  boop: ['Boop!', 'Hey, my nose!', 'Boop you too!'],
  highFive: ['High five!', 'Up top!', 'Go, team!'],
  hug: ['Big hug!', 'I needed that.', 'You’re the best.'],
  pat: ['Mmm, that’s nice.', 'More pats, please!', 'Right there…'],
  tickle: ['Hehe, that tickles!', 'Not my belly!', 'Hahaha, stop!'],
};
export const replyTo = (gesture: MochiGesture, count: number) =>
  replies[gesture][count % replies[gesture].length];

export const mugLines: Record<ReturnType<typeof getMugShape>['kind'], string> = {
  cup: 'Little sips count!',
  mug: 'Ahh, so refreshing!',
  big: 'That was a big one!',
  jug: 'Phew, the whole jug!',
};
