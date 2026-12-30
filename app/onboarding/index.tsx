import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@shared/components/themed-text';
import { useTheme } from 'react-native-paper';

import { MochiHero } from '@modules/hydration/components/mochi-screen';
import { useMochiMotion } from '@modules/hydration/components/mochi-river';
import { DEFAULT_HYDRATION_GOAL_ML, useOnboardingState } from '@modules/onboarding';
import {
  disableReminders,
  loadReminderPreferences,
} from '@modules/reminders/services/reminder-engine';
import {
  ChoiceCard,
  OnboardingPage,
  PrimaryButton,
  SecondaryButton,
  SectionHeader,
} from '@shared/components';
import type { AppTheme } from '@shared/theme';

const benefits = [
  {
    description: 'Log quickly and return to your day.',
    label: 'Fast tracking',
  },
  {
    description: 'Use reminders only when they help.',
    label: 'Gentle support',
  },
  {
    description: 'Your habit works offline and stays on your device.',
    label: 'Private by default',
  },
] as const;

export default function OnboardingWelcomeScreen() {
  const { motion } = useMochiMotion();
  const theme = useTheme<AppTheme>();
  const { complete, state } = useOnboardingState();

  useEffect(() => {
    if (state.onboardingCompleted) {
      router.replace('/');
    }
  }, [state.onboardingCompleted]);

  const handleUseDefaults = async () => {
    await disableReminders(loadReminderPreferences());
    complete({
      hydrationGoal: DEFAULT_HYDRATION_GOAL_ML,
      reminderPreference: 'manual',
    });
    router.replace('/');
  };

  return (
    <OnboardingPage
      actions={
        <>
          <PrimaryButton
            accessibilityLabel="Set up my hydration goal"
            label="Set up my goal"
            onPress={() => {
              router.push('/onboarding/goal');
            }}
          />
          <SecondaryButton
            accessibilityLabel="Use default hydration settings"
            label="Use defaults"
            onPress={() => {
              void handleUseDefaults();
            }}
          />
        </>
      }
      currentStep={1}
      totalSteps={3}
      hero={
        <MochiHero
          bleed={24}
          message="Hi, I’m Mochi! Let’s sip together."
          motion={motion}
          size="regular"
        />
      }
    >
      <View style={styles.hero}>
        <SectionHeader
          eyebrow="Welcome"
          subtitle="Track water quickly and get gentle reminders when you want them."
          title="Let's build a hydration habit."
        />
      </View>

      <View style={styles.benefits}>
        {benefits.map((benefit) => (
          <ChoiceCard
            key={benefit.label}
            accessibilityLabel={`${benefit.label}. ${benefit.description}`}
            description={benefit.description}
            label={benefit.label}
          />
        ))}
      </View>

      <Text
        style={[
          styles.note,
          {
            color: theme.app.colors.textSecondary,
            fontSize: theme.app.typography.fontSize.caption,
            lineHeight: theme.app.typography.lineHeight.caption,
          },
        ]}
      >
        No account needed. You can adjust everything later.
      </Text>
    </OnboardingPage>
  );
}

const styles = StyleSheet.create({
  benefits: {
    gap: 12,
  },
  hero: {
    alignItems: 'center',
    gap: 24,
  },
  note: {
    textAlign: 'center',
  },
});
