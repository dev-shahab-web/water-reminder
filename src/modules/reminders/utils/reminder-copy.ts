type ReminderCopy = { message: string; title: string };

/** Mochi invites and never scolds. No guilt, no pressure, no medical claims. */
export const reminderCopyCatalog = {
  almost_there: { message: 'The full mug is in sight.', title: 'Almost there with Mochi' },
  little_water_refresh: {
    message: 'A little water can help you feel refreshed.',
    title: 'Mochi saved you a sip',
  },
  nice_rhythm_today: { message: 'You are doing great today.', title: 'Mochi likes your rhythm' },
  small_sip_keep_habit: {
    message: 'A small sip can keep the habit going.',
    title: 'A sip with Mochi?',
  },
  small_sip_steady: { message: 'Small sip, steady habit.', title: 'Mochi raised a mug' },
  stay_refreshed: { message: 'Stay refreshed.', title: 'Mochi is by the river' },
  take_moment_hydrate: {
    message: 'Take a moment to hydrate.',
    title: 'A little break with Mochi?',
  },
  time_for_sip: { message: 'Time for a sip.', title: 'Sip time with Mochi' },
} as const satisfies Record<string, ReminderCopy>;

export type ReminderCopyKey = keyof typeof reminderCopyCatalog;

export const resolveReminderCopy = (copyKey: ReminderCopyKey): ReminderCopy =>
  reminderCopyCatalog[copyKey];
