import { useState } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';
import { useTheme } from 'react-native-paper';

import { useQuickAddPresets } from '@modules/hydration/hooks/use-quick-add-presets';
import { formatGlassCapacity } from '@modules/hydration/utils/glass-options';
import { getOnboardingState } from '@modules/onboarding/repository/onboarding-storage';
import { useSettingsSnapshot } from '@modules/settings/hooks/use-settings';
import { formatMeasurementAmount } from '@modules/settings/utils/settings-options';
import { GlassSurface } from '@shared/components/glass-surface';
import { Text } from '@shared/components/themed-text';
import type { AppTheme } from '@shared/theme';

import { resolveReminderCopy } from '../utils/reminder-copy';

// The very pictures Android draws, see plugins/water-reminder-notifications.
const pictures = {
  day: {
    portrait: require('../../../../assets/mochi/notifications/notification_mochi_day.webp'),
    scene: require('../../../../assets/mochi/notifications/notification_scene_day.webp'),
  },
  dusk: {
    portrait: require('../../../../assets/mochi/notifications/notification_mochi_dusk.webp'),
    scene: require('../../../../assets/mochi/notifications/notification_scene_dusk.webp'),
  },
  night: {
    portrait: require('../../../../assets/mochi/notifications/notification_mochi_night.webp'),
    scene: require('../../../../assets/mochi/notifications/notification_scene_night.webp'),
  },
} as const;
const tracker = require('../../../../assets/mochi/notifications/notification_tracker.webp');
const mug = require('../../../../assets/mochi/notifications/notification_goal.webp');

/** The same hours as MochiMood in the native notification. */
export const getNotificationMood = (hour: number): keyof typeof pictures =>
  hour >= 6 && hour < 17 ? 'day' : hour >= 17 && hour < 20 ? 'dusk' : 'night';

const quarters = [0, 1, 2, 3];
const share = 0.6;

export function NotificationPreview({
  snoozeEnabled,
  snoozeMinutes,
}: {
  snoozeEnabled: boolean;
  snoozeMinutes: number;
}) {
  const theme = useTheme<AppTheme>();
  const { presets } = useQuickAddPresets();
  const { measurementUnit } = useSettingsSnapshot();
  const [mood] = useState(() => pictures[getNotificationMood(new Date().getHours())]);
  const [goal] = useState(() => getOnboardingState().hydrationGoal);
  const label = formatGlassCapacity(presets[0]?.amountMl ?? 250, measurementUnit);
  const copy = resolveReminderCopy('time_for_sip');
  const amount = `${formatMeasurementAmount(Math.round(goal * share), measurementUnit)} of ${formatMeasurementAmount(goal, measurementUnit)}`;
  const ink = { color: theme.app.colors.textPrimary };
  const muted = { color: theme.app.colors.textSecondary };
  const accent = { color: theme.colors.primary };
  // Android 16 draws the progress itself, with a portrait. Older versions show the river.
  const modern = Platform.OS === 'android' && Number(Platform.Version) >= 36;

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.heading, ink]}>
        Your notification
      </Text>
      <GlassSurface style={styles.card}>
        <Text style={[styles.caption, muted]}>Water Reminder · {modern ? 'now' : amount}</Text>
        <View style={styles.content}>
          <View style={styles.copy}>
            <Text style={[styles.title, ink]}>{copy.title}</Text>
            <Text style={[styles.message, muted]}>
              {modern
                ? `${amount} today. ${copy.message}`
                : `${copy.message} Your ${label} mug is ready.`}
            </Text>
          </View>
          {modern && <Image accessible={false} source={mood.portrait} style={styles.portrait} />}
        </View>
        {!modern && <Image accessible={false} source={mood.scene} style={styles.scene} />}
        <View style={styles.river}>
          <View style={styles.track}>
            {quarters.map((part) => (
              <View key={part} style={styles.quarter}>
                <View
                  style={[
                    styles.water,
                    { width: `${Math.min(1, Math.max(0, share * 4 - part)) * 100}%` },
                  ]}
                />
              </View>
            ))}
            <Image accessible={false} source={tracker} style={styles.tracker} />
          </View>
          <Image accessible={false} source={mug} style={styles.mug} />
        </View>
        <View style={styles.actions} accessibilityLabel="Notification action preview">
          <Text style={[styles.action, accent]}>Log {label}</Text>
          {snoozeEnabled && <Text style={[styles.action, accent]}>Snooze {snoozeMinutes}m</Text>}
          <Text style={[styles.action, accent]}>Dismiss</Text>
        </View>
      </GlassSurface>
      <Text style={[styles.caption, muted]}>
        Uses your first glass in My glasses. Mochi moves along with your day, and the river follows
        the clock.
        {'\n'}Preview — appearance follows your Android device.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  heading: { fontSize: 20, fontWeight: '700' },
  card: { borderRadius: 24, padding: 18, gap: 12 },
  caption: { fontSize: 12, lineHeight: 18, flexShrink: 1 },
  content: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  copy: { flex: 1, gap: 4 },
  title: { fontSize: 17, fontWeight: '800' },
  message: { fontSize: 14, lineHeight: 20 },
  portrait: { borderRadius: 14, height: 56, width: 56 },
  scene: { aspectRatio: 960 / 307, height: undefined, width: '100%' },
  river: { alignItems: 'center', flexDirection: 'row', gap: 8, height: 30 },
  track: { alignItems: 'center', flex: 1, flexDirection: 'row', gap: 3 },
  quarter: {
    backgroundColor: 'rgba(47, 143, 174, 0.25)',
    borderRadius: 4,
    flex: 1,
    height: 8,
    overflow: 'hidden',
  },
  water: { backgroundColor: '#2F8FAE', height: 8 },
  tracker: {
    height: 28,
    left: `${share * 100}%`,
    marginLeft: -17,
    position: 'absolute',
    width: 34,
  },
  mug: { height: 26, width: 26 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 20 },
  action: { fontSize: 13, fontWeight: '700', paddingVertical: 6 },
});
