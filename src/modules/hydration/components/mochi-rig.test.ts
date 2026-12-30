import { describe, expect, it, jest } from '@jest/globals';

import { getMugShape } from '@shared/components/mug-shape';

import {
  createRig,
  gestureAt,
  getCueMs,
  getDrinkMs,
  getSteps,
  getWalkMs,
  perform,
  replyTo,
  settle,
  settleGapMs,
  walkDelayMs,
  type MochiCue,
} from './mochi-rig';

type Step = { duration: number; value: number };

// Keeps every scheduled step, so whole performances can be read back.
jest.mock('react-native-reanimated', () => {
  const ease = (t: number) => t;
  return {
    Easing: {
      back: () => ease,
      cubic: ease,
      elastic: () => ease,
      in: () => ease,
      inOut: () => ease,
      out: () => ease,
      quad: ease,
      sin: ease,
    },
    cancelAnimation: () => undefined,
    makeMutable: (value: unknown) => ({
      set(next: unknown) {
        this.value = next;
      },
      value,
    }),
    withSequence: (...steps: Step[]) => steps,
    withTiming: (value: number, { duration }: { duration: number }) => ({ duration, value }),
  };
});

describe('Mochi’s cups', () => {
  it('gives bigger drinks a bigger cup and more swallows', () => {
    const shapes = [250, 500, 750, 1000].map(getMugShape);
    expect(shapes.map(({ kind }) => kind)).toEqual(['cup', 'mug', 'big', 'jug']);
    expect(shapes.map(({ sips }) => sips)).toEqual([2, 3, 4, 5]);
    expect(getDrinkMs(1000)).toBeGreaterThan(getDrinkMs(250));
  });

  it('swallows once per sip', () => {
    const show = perform(createRig(), 'sip', { action: 'drink', amountMl: 750 });
    expect(show.ticks).toHaveLength(getMugShape(750).sips);
    expect(show.duration).toBe(getDrinkMs(750));
  });

  it('celebrates only after the cup is empty, within the time the screen waits', () => {
    (['cheer', 'leap', 'party'] as const).forEach((finale) => {
      const cue = { action: 'drink', amountMl: 250, finale } as const;
      const show = perform(createRig(), 'joy', cue);
      const party = show.bursts.filter(({ kind }) => ['stars', 'confetti'].includes(kind));
      expect(party.length).toBeGreaterThan(0);
      party.forEach(({ at }) => expect(at).toBeGreaterThanOrEqual(getDrinkMs(250)));
      expect(show.duration).toBe(getCueMs(cue));
    });
  });
});

describe('touching Mochi', () => {
  it('reads the place that was touched', () => {
    expect(gestureAt(120, 25, 'hello')).toBe('pat');
    expect(gestureAt(120, 84, 'hello')).toBe('boop');
    expect(gestureAt(120, 190, 'hello')).toBe('tickle');
    expect(gestureAt(205, 150, 'hello')).toBe('highFive');
  });

  it('follows the head down when Mochi is lying on the rock', () => {
    expect(gestureAt(120, 84, 'rest')).toBe('pat');
    expect(gestureAt(120, 190, 'rest')).toBe('boop');
  });

  it('does not repeat itself on the next touch', () => {
    expect(replyTo('boop', 0)).not.toBe(replyTo('boop', 1));
    expect(replyTo('boop', 3)).toBe(replyTo('boop', 0));
  });
});

describe('every performance', () => {
  const cues: Omit<MochiCue, 'id'>[] = [
    ...(['boop', 'pat', 'tickle', 'highFive', 'hug', 'wave', 'nod', 'yawn', 'look'] as const).map(
      (action) => ({ action }),
    ),
    ...(
      [
        'ears',
        'wag',
        'sniff',
        'cheer',
        'leap',
        'party',
        'stretch',
        'peer',
        'skip',
        'visitor',
      ] as const
    ).map((action) => ({ action })),
    ...[250, 500, 750, 1000].map((amountMl) => ({ action: 'drink', amountMl }) as const),
    { action: 'drink', amountMl: 1000, finale: 'party' },
  ];

  it.each(cues)('brings Mochi back to rest: %j', (cue) => {
    const resting = createRig();
    settle(resting, 'hello');
    const rig = createRig();
    const show = perform(rig, 'hello', cue);
    (Object.keys(rig) as (keyof typeof rig)[]).forEach((name) => {
      const steps = rig[name].value as unknown as Step | Step[] | number;
      if (typeof steps === 'number' || !Array.isArray(steps)) return;
      const total = steps.reduce((sum, { duration }) => sum + duration, 0);
      expect({ name, value: steps[steps.length - 1].value }).toEqual({
        name,
        value: resting[name].value,
      });
      // The otter settles a moment after the show; nothing may be cut off by that.
      expect({ late: total > show.duration + settleGapMs + 1, name }).toEqual({
        late: false,
        name,
      });
      expect(steps.every(({ duration }) => duration > 0)).toBe(true);
    });
  });
});

describe('Mochi’s walks', () => {
  it('takes more steps for a longer way, always ending on both feet', () => {
    const steps = [0, 3, 5, 8].map(getSteps);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    steps.forEach((count) => {
      expect(count).toBeGreaterThan(0);
      expect(count % 2).toBe(0);
    });
  });

  it('does not sit down before it has arrived', () => {
    const show = perform(createRig(), 'hello', { action: 'walk' }, { direction: 1, steps: 6 });
    expect(show.duration).toBeGreaterThanOrEqual(walkDelayMs + getWalkMs(6));
  });

  it('strolls instead of rushing', () => {
    expect(getWalkMs(6) / 6).toBeGreaterThan(300);
  });
});
