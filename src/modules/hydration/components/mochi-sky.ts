import { useEffect, useState } from 'react';

export type Sky = {
  /** Shares of daylight, sunrise or sunset, and night. They add up to 1. */
  day: number;
  golden: number;
  night: number;
  /** How far the sun and moon are along their paths, from rising (0) to setting (1). */
  moon: number;
  sun: number;
};

type Light = readonly [day: number, golden: number, night: number];
const day: Light = [1, 0, 0];
const golden: Light = [0, 1, 0];
const night: Light = [0, 0, 1];
const hours: readonly (readonly [hour: number, light: Light])[] = [
  [0, night],
  [4.8, night],
  [6, golden],
  [6.8, golden],
  [8.2, day],
  [16.2, day],
  [17.7, golden],
  [18.6, golden],
  [20, night],
  [24, night],
];
const sunrise = 5.7;
const sunset = 18.9;
const moonrise = 18.6;
const moonset = 6;

/** The light over the river at this time of day. */
export const getSky = (date: Date): Sky => {
  const hour = date.getHours() + date.getMinutes() / 60;
  const next = Math.max(
    1,
    hours.findIndex(([at]) => at > hour),
  );
  const [from, before] = hours[next - 1];
  const [to, after] = hours[next];
  const t = (hour - from) / (to - from);
  const mix = t * t * (3 - 2 * t);
  const [d, g, n] = before.map((value, index) => value + (after[index] - value) * mix);
  return {
    day: d,
    golden: g,
    moon: ((hour - moonrise + 24) % 24) / (moonset - moonrise + 24),
    night: n,
    sun: (hour - sunrise) / (sunset - sunrise),
  };
};

/** Follows the clock, one small step a minute. */
export function useSky(active: boolean) {
  const [sky, setSky] = useState(() => getSky(new Date()));
  useEffect(() => {
    if (!active) return;
    const update = () => setSky(getSky(new Date()));
    // Catches up after the app has been away.
    const first = setTimeout(update, 0);
    const timer = setInterval(update, 60000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [active]);
  return sky;
}

/** The pictures of the hour, each covering the ones before it by just its own share. */
export const getBankLayers = ({ day, golden, night }: Pick<Sky, 'day' | 'golden' | 'night'>) => {
  let total = 0;
  return Object.entries({ day, golden, night }).flatMap(([light, share]) => {
    if (share < 0.01) return [];
    total += share;
    return [{ light: light as 'day' | 'golden' | 'night', opacity: share / total }];
  });
};
