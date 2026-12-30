import { router } from 'expo-router';
import { Text } from '@shared/components/themed-text';
import { useTheme } from 'react-native-paper';

import { MochiScreen } from '@modules/hydration/components/mochi-screen';
import { ReminderCard } from '@modules/reminders';
import { NotificationPreview } from '@modules/reminders/components/notification-preview';
import { SecondaryButton } from '@shared/components';
import type { AppTheme } from '@shared/theme';

import { useSettings } from '../hooks/use-settings';

export function ReminderSettingsScreen() {
  const theme = useTheme<AppTheme>();
  const { isBusy, reminders, sendTestNotification, statusMessage } = useSettings();

  return (
    <MochiScreen
      message="I’ll nudge you softly."
      onBack={() => {
        router.back();
      }}
      title="Reminders"
    >
      <NotificationPreview
        snoozeEnabled={reminders.preferences.snoozeEnabled}
        snoozeMinutes={reminders.preferences.defaultSnoozeMinutes}
      />
      <SecondaryButton
        accessibilityLabel="Choose your notification glass"
        icon="cup-water"
        label="Choose notification glass"
        onPress={() => router.push('/quick-add-presets')}
      />

      <ReminderCard
        defaultSnoozeMinutes={reminders.preferences.defaultSnoozeMinutes}
        enabled={reminders.preferences.enabled}
        intervalMinutes={reminders.preferences.intervalMinutes}
        mode={reminders.preferences.mode}
        onDefaultSnoozeChange={reminders.updateDefaultSnooze}
        onIntervalChange={reminders.updateInterval}
        onModeChange={reminders.updateMode}
        onPause={(option) => {
          void reminders.pause(option);
        }}
        onResume={reminders.resume}
        onNotificationSoundPress={() => {
          void reminders.openNotificationSoundSettings();
        }}
        onSleepTimeChange={reminders.updateSleepTime}
        onSnoozeEnabledChange={reminders.updateSnoozeEnabled}
        onToggleEnabled={() => {
          void reminders.toggleEnabled();
        }}
        onVibrationChange={reminders.updateVibration}
        onWakeTimeChange={reminders.updateWakeTime}
        permissionMessage={reminders.permissionMessage}
        preview={reminders.preview}
        sleepTime={reminders.preferences.sleepTime}
        snoozeEnabled={reminders.preferences.snoozeEnabled}
        status={reminders.status}
        summary={reminders.summary}
        vibrationEnabled={reminders.preferences.vibrationEnabled}
        wakeTime={reminders.preferences.wakeTime}
      />

      <SecondaryButton
        accessibilityLabel="Send a test notification"
        disabled={isBusy}
        icon="bell-ring"
        label="Test notification"
        onPress={() => {
          void sendTestNotification();
        }}
      />
      {statusMessage ? (
        <Text accessibilityLiveRegion="polite" style={{ color: theme.app.colors.textSecondary }}>
          {statusMessage}
        </Text>
      ) : null}
    </MochiScreen>
  );
}
