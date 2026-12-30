import { GlassSurface } from '@shared/components/glass-surface';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Text } from '@shared/components/themed-text';
import { useTheme } from 'react-native-paper';

import { MochiHero } from '@modules/hydration/components/mochi-screen';
import { useMochiMotion } from '@modules/hydration/components/mochi-river';
import {
  DEFAULT_HYDRATION_GOAL_ML,
  clampHydrationGoal,
  useOnboardingState,
} from '@modules/onboarding';
import {
  disableReminders,
  enableReminders,
  loadReminderPreferences,
  reconcileReminderSchedule,
} from '@modules/reminders/services/reminder-engine';
import { OnboardingPage, PrimaryButton, SecondaryButton, SectionHeader } from '@shared/components';
import type { AppTheme } from '@shared/theme';

export default function ReminderPermissionScreen() {
  const { motion } = useMochiMotion();
  const theme = useTheme<AppTheme>();
  const params = useLocalSearchParams<{ hydrationGoal?: string }>();
  const { complete, state } = useOnboardingState();
  const [isRequestingPermission, setIsRequestingPermission] = useState(false);
  const [permissionMessage, setPermissionMessage] = useState<string | undefined>();

  useEffect(() => {
    if (state.onboardingCompleted) {
      router.replace('/');
    }
  }, [state.onboardingCompleted]);

  const hydrationGoal = useMemo(() => {
    const parsedGoal = Number(params.hydrationGoal);

    return Number.isFinite(parsedGoal) ? clampHydrationGoal(parsedGoal) : DEFAULT_HYDRATION_GOAL_ML;
  }, [params.hydrationGoal]);

  const finishOnboarding = (reminderPreference: 'manual' | 'enabled' | 'denied') => {
    complete({
      hydrationGoal,
      reminderPreference,
    });
    router.replace('/');
  };

  const skipReminders = async () => {
    await disableReminders(loadReminderPreferences());
    finishOnboarding('manual');
  };

  const handleEnableReminders = async () => {
    setIsRequestingPermission(true);
    setPermissionMessage(undefined);

    try {
      const result = await enableReminders(loadReminderPreferences());

      if (result.granted) {
        await reconcileReminderSchedule({
          goalAmount: hydrationGoal,
          preferences: result.preferences,
          totalAmount: 0,
        });
        finishOnboarding('enabled');
        return;
      }

      setPermissionMessage('No problem. Water tracking still works without notifications.');
      finishOnboarding('denied');
    } catch {
      setPermissionMessage(
        'Notifications are unavailable right now. You can keep tracking manually.',
      );
      finishOnboarding('manual');
    } finally {
      setIsRequestingPermission(false);
    }
  };

  return (
    <OnboardingPage
      actions={
        <>
          <PrimaryButton
            accessibilityLabel="Enable gentle reminder notifications"
            disabled={isRequestingPermission}
            label={isRequestingPermission ? 'Opening permission...' : 'Enable reminders'}
            onPress={handleEnableReminders}
          />
          <SecondaryButton
            accessibilityLabel="Skip reminder notifications for now"
            disabled={isRequestingPermission}
            label="Not now"
            onPress={() => {
              void skipReminders();
            }}
          />
        </>
      }
      currentStep={3}
      totalSteps={3}
      hero={<MochiHero bleed={24} message="I can nudge you softly." motion={motion} />}
    >
      <SectionHeader
        eyebrow="Reminders"
        subtitle="You can pause or turn them off anytime."
        title="Get gentle reminders during the hours you choose."
      />

      <GlassSurface
        style={[
          styles.summary,
          {
            borderRadius: theme.app.radius.lg,
          },
        ]}
      >
        <Text
          style={[
            styles.summaryLabel,
            {
              color: theme.app.colors.textSecondary,
              fontSize: theme.app.typography.fontSize.label,
              lineHeight: theme.app.typography.lineHeight.label,
            },
          ]}
        >
          Selected goal
        </Text>
        <Text
          style={[
            styles.summaryValue,
            {
              color: theme.app.colors.textPrimary,
              fontSize: theme.app.typography.fontSize.title,
              lineHeight: theme.app.typography.lineHeight.title,
            },
          ]}
        >
          {hydrationGoal} ml per day
        </Text>
      </GlassSurface>

      <Text
        style={[
          styles.privacyNote,
          {
            color: theme.app.colors.textSecondary,
            fontSize: theme.app.typography.fontSize.caption,
            lineHeight: theme.app.typography.lineHeight.caption,
          },
        ]}
      >
        Your hydration tracking works without notifications.
      </Text>

      {permissionMessage === undefined ? null : (
        <Text
          accessibilityRole="alert"
          style={[
            styles.permissionMessage,
            {
              color: theme.app.colors.textSecondary,
              fontSize: theme.app.typography.fontSize.caption,
              lineHeight: theme.app.typography.lineHeight.caption,
            },
          ]}
        >
          {permissionMessage}
        </Text>
      )}
    </OnboardingPage>
  );
}

const styles = StyleSheet.create({
  permissionMessage: {
    textAlign: 'center',
  },
  privacyNote: {
    textAlign: 'center',
  },
  summary: {
    borderWidth: 1,
    gap: 6,
    padding: 18,
  },
  summaryLabel: {
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  summaryValue: {
    fontWeight: '800',
  },
});
