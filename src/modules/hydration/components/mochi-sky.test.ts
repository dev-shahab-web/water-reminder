import { describe, expect, it } from '@jest/globals';

import { getSky } from './mochi-sky';

const at = (hour: number, minute = 0) => getSky(new Date(2026, 5, 1, hour, minute));

describe('the sky over the river', () => {
  it('follows the clock', () => {
    expect(at(12)).toMatchObject({ day: 1, golden: 0, night: 0 });
    expect(at(6, 30).golden).toBe(1);
    expect(at(18).golden).toBe(1);
    expect(at(23)).toMatchObject({ day: 0, golden: 0, night: 1 });
    expect(at(2).night).toBe(1);
  });

  it('never jumps, not even at midnight', () => {
    let before = at(23, 59);
    for (let minute = 0; minute < 24 * 60; minute += 1) {
      const now = at(0, minute);
      expect(now.day + now.golden + now.night).toBeCloseTo(1);
      (['day', 'golden', 'night'] as const).forEach((part) => {
        expect(Math.abs(now[part] - before[part])).toBeLessThan(0.04);
      });
      before = now;
    }
  });

  it('moves the sun by day and the moon by night', () => {
    expect(at(8).sun).toBeLessThan(at(16).sun);
    expect(at(12).sun).toBeCloseTo(0.5, 1);
    expect(at(21).moon).toBeLessThan(at(3).moon);
    expect(at(3).moon).toBeLessThan(1);
  });
});
