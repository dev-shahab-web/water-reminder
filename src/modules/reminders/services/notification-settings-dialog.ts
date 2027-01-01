import { openAppNotificationSettings } from '@platform/notifications';
import { showDialog } from '@shared/dialog/dialog-service';

/** For when Android no longer shows its own question. */
export const offerNotificationSettings = (onOpen?: () => void): void => {
  showDialog(
    'Notifications are off',
    'Android won’t ask again. Turn on notifications for Water Reminder in Android settings, then come back.',
    [
      { text: 'Not now', style: 'cancel' },
      {
        text: 'Open settings',
        onPress: () => {
          onOpen?.();
          void openAppNotificationSettings();
        },
      },
    ],
  );
};
