import { describe, expect, it } from '@jest/globals';

import { getLocalDateKey } from '../../utils/date';
import { getWeekDays } from './week';

describe('getWeekDays', () => {
  it.each([
    ['a Monday', new Date(2026, 11, 28)],
    ['midweek', new Date(2026, 11, 30, 23, 59)],
    ['a Sunday in the next year', new Date(2027, 0, 3)],
  ])('returns Monday to Sunday for %s', (_, date) => {
    expect(getWeekDays(date).map(getLocalDateKey)).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
  });
});
