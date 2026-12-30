// Google Play decides which update is available to each account/device/track.
export const engagementConfig = {
  playPackage: 'com.shahab.waterreminder',
  review: {
    firstReminderDays: 5,
    repeatDays: 7,
    title: 'How are you and Mochi getting along?',
    body: 'Share an honest review on Google Play. Your feedback helps us improve.',
  },
  updates: {
    backgroundCheckHours: 12,
    promptSnoozeHours: 24,
    title: 'Mochi has something new for you',
    body: 'A new version is ready. Open the app to update with Google Play.',
  },
} as const;
