import { describe, expect, it, jest } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { getNotificationMood } from './notification-preview';

jest.mock('@shared/components/glass-surface', () => ({ GlassSurface: () => null }));
jest.mock('@modules/hydration/hooks/use-quick-add-presets', () => ({}));
jest.mock('@modules/onboarding/repository/onboarding-storage', () => ({}));
jest.mock('@modules/settings/hooks/use-settings', () => ({}));

describe('the river in the notification preview', () => {
  it('follows the clock', () => {
    expect([5, 6, 16, 17, 19, 20, 0].map(getNotificationMood)).toEqual([
      ...['night', 'day', 'day', 'dusk', 'dusk', 'night', 'night'],
    ]);
  });

  it('changes at the same hours as the notification itself', () => {
    const native = readFileSync(
      join(
        __dirname,
        '../../../../plugins/water-reminder-notifications/android/java/MochiNotification.kt',
      ),
      'utf8',
    );
    const hours = (name: string) => {
      const [, from, to] = new RegExp(`in (\\d+)\\.\\.(\\d+) -> ${name}`).exec(native) ?? [];
      return [Number(from), Number(to)];
    };
    const [first, last] = [hours('DAY'), hours('DUSK')];
    expect(first.map((hour) => getNotificationMood(hour))).toEqual(['day', 'day']);
    expect(last.map((hour) => getNotificationMood(hour))).toEqual(['dusk', 'dusk']);
    expect(getNotificationMood(first[0]! - 1)).toBe('night');
    expect(getNotificationMood(last[1]! + 1)).toBe('night');
  });
});
