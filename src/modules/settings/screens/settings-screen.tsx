import { router } from 'expo-router';
import { useState } from 'react';
import { Keyboard, Linking, StyleSheet, View } from 'react-native';
import { AppSwitch } from '@shared/components/app-switch';
import { showDialog } from '@shared/dialog/dialog-service';
import { Text, TextInput } from '@shared/components/themed-text';
import { useTheme } from 'react-native-paper';

import { appConfig, releaseLinks } from '@core/config';
import { MochiScreen } from '@modules/hydration/components/mochi-screen';
import { MochiSheet } from '@modules/hydration/components/mochi-sheet';
import { HealthConnectCard } from '@modules/health-connect';
import { PremiumBanner } from '@modules/premium/components/premium-banner';
import { PremiumPromotionSettings } from '@modules/premium/components/premium-promotion-settings';
import { EngagementSettings } from '@modules/app-engagement/components/engagement-settings';
import { trackEvent } from '@platform/telemetry';
import { PrimaryButton, SecondaryButton } from '@shared/components';
import type { AppTheme } from '@shared/theme';

import { SegmentedSetting } from '../components/segmented-setting';
import { SettingsRow } from '../components/settings-row';
import { SettingsSection } from '../components/settings-section';
import { useSettings } from '../hooks/use-settings';
import type { MeasurementUnit, ThemePreference } from '../types';

const themeOptions: { label: string; value: ThemePreference }[] = [
  { label: 'System', value: 'system' },
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
];

const unitOptions: { label: string; value: MeasurementUnit }[] = [
  { label: 'ml', value: 'ml' },
  { label: 'oz', value: 'oz' },
];

const startOfDayOptions = [
  { label: 'Midnight', value: '00:00' },
  { label: '4 AM', value: '04:00' },
  { label: '6 AM', value: '06:00' },
] as const;

const openUrl = async (url: string, fallbackMessage: string) => {
  if (url.length === 0) {
    showDialog('Link unavailable', fallbackMessage);
    return;
  }

  try {
    await Linking.openURL(url);
  } catch {
    showDialog('Could not open link', fallbackMessage);
  }
};

export function SettingsScreen() {
  const theme = useTheme<AppTheme>();
  const {
    appInformation,
    clearExport,
    dataSummary,
    exportPayload,
    goalAmountInUnit,
    importDatabase,
    isBusy,
    prepareExport,
    reminders,
    resetHistory,
    sendTestNotification,
    settings,
    statusMessage,
    updateGoalAmount,
    updateMeasurementUnit,
    updateReduceMotion,
    updateLogSoundEnabled,
    updateShareAnonymousDiagnostics,
    updateStartOfDay,
    updateThemePreference,
  } = useSettings();
  const [goalDraft, setGoalDraft] = useState<
    { unit: MeasurementUnit; value: string } | undefined
  >();
  const [importPayload, setImportPayload] = useState('');
  const [importVisible, setImportVisible] = useState(false);
  const goalInput =
    goalDraft?.unit === settings.measurementUnit ? goalDraft.value : String(goalAmountInUnit);

  const confirmGoalUpdate = () => {
    const parsedAmount = Number.parseInt(goalInput, 10);

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      showDialog('Goal needs a number', 'Enter a daily goal greater than zero.');
      return;
    }

    Keyboard.dismiss();
    updateGoalAmount(parsedAmount);
    setGoalDraft(undefined);
  };

  const confirmResetStatistics = () => {
    showDialog(
      'Reset statistics?',
      'Statistics are calculated from local hydration history. This clears the local history used for charts and streaks.',
      [
        { style: 'cancel', text: 'Keep data' },
        {
          onPress: () => {
            void resetHistory();
          },
          style: 'destructive',
          text: 'Reset',
        },
      ],
    );
  };

  const confirmDeleteHistory = () => {
    showDialog(
      'Delete all hydration history?',
      'This removes every local water log from this device. It cannot be undone.',
      [
        { style: 'cancel', text: 'Keep history' },
        {
          onPress: () => {
            void resetHistory();
          },
          style: 'destructive',
          text: 'Delete',
        },
      ],
    );
  };

  const confirmImport = () => {
    showDialog(
      'Import hydration data?',
      'This replaces the local hydration history on this device with the imported export.',
      [
        { style: 'cancel', text: 'Cancel' },
        {
          onPress: async () => {
            try {
              await importDatabase(importPayload);
              setImportPayload('');
              setImportVisible(false);
            } catch {
              showDialog('Import failed', 'Use a valid Water Reminder export.');
            }
          },
          text: 'Import',
        },
      ],
    );
  };

  const showPrivacyPolicy = () => {
    trackEvent('privacy_policy_opened', { source: 'app' });
    if (releaseLinks.privacyPolicyUrl.length > 0) {
      void openUrl(releaseLinks.privacyPolicyUrl, 'The privacy policy is not available yet.');
      return;
    }

    showDialog(
      'Privacy Policy',
      'Hydration records and Health Connect data are stored locally and are never included in telemetry. When enabled, anonymous usage events and crash diagnostics may be sent to Google Firebase to improve reliability.',
    );
  };

  const showTerms = () => {
    trackEvent('terms_opened', { source: 'app' });
    if (releaseLinks.termsUrl.length > 0) {
      void openUrl(releaseLinks.termsUrl, 'The terms are not available yet.');
      return;
    }

    showDialog(
      'Terms',
      'Water Reminder is a general wellness utility. It does not provide medical advice. You control local data, reminders, and optional Health Connect access from this device.',
    );
  };

  const showOpenSourceLicenses = () => {
    if (releaseLinks.licensesUrl.length > 0) {
      void openUrl(releaseLinks.licensesUrl, 'Open source notices are not available yet.');
      return;
    }

    showDialog(
      'Open Source Licenses',
      'This app is built with open-source software including Expo, React Native, React Native Paper, Redux Toolkit, React Query, Reanimated, MMKV, SQLite, React Native Firebase, Health Connect libraries, and Android Jetpack Glance. Notices are included with the release documentation.',
    );
  };

  const openFeedback = () => {
    trackEvent('feedback_opened', { source: 'app' });
    void openUrl(
      `mailto:${releaseLinks.feedbackEmail}?subject=${encodeURIComponent(`${appConfig.name} feedback`)}`,
      'Open your email app and mention Water Reminder feedback in the subject.',
    );
  };

  const openRateApp = () => {
    trackEvent('rate_app_opened', { source: 'app' });
    router.push('/feedback');
  };

  const openGitHub = () => {
    void openUrl(
      releaseLinks.githubUrl,
      'The public source link will be added when the repository is published.',
    );
  };

  return (
    <MochiScreen
      message="Make yourself at home."
      onBack={() => {
        router.back();
      }}
      paused={importVisible || exportPayload !== undefined}
      title="Settings"
    >
      {statusMessage === undefined ? null : (
        <Text
          accessibilityLiveRegion="polite"
          style={[
            styles.statusMessage,
            {
              backgroundColor: theme.colors.primaryContainer,
              borderRadius: theme.app.radius.md,
              color: theme.app.colors.textPrimary,
              fontSize: theme.app.typography.fontSize.caption,
              lineHeight: theme.app.typography.lineHeight.caption,
            },
          ]}
        >
          {statusMessage}
        </Text>
      )}

      <PremiumBanner />

      <SettingsSection subtitle="Daily hydration stays personal and local." title="General">
        <View style={styles.goalEditor}>
          <SettingsRow
            icon="target"
            label="Daily goal"
            supportingText={`Current unit: ${settings.measurementUnit}`}
          />
          <View style={styles.inlineForm}>
            <TextInput
              accessibilityLabel="Daily hydration goal"
              keyboardType="number-pad"
              onChangeText={(value) => {
                setGoalDraft({
                  unit: settings.measurementUnit,
                  value: value.replace(/\D/g, ''),
                });
              }}
              style={[
                styles.input,
                {
                  backgroundColor: theme.app.colors.surfaceSubtle,
                  borderColor: theme.app.colors.borderSubtle,
                  borderRadius: theme.app.radius.md,
                  color: theme.app.colors.textPrimary,
                  fontSize: theme.app.typography.fontSize.body,
                },
              ]}
              value={goalInput}
            />
            <PrimaryButton
              accessibilityLabel="Save daily hydration goal"
              disabled={isBusy}
              icon="check"
              label="Save"
              onPress={confirmGoalUpdate}
              style={styles.saveButton}
            />
          </View>
        </View>
        <SettingsRow controlLayout="stacked" icon="cup-water" label="Measurement unit">
          <SegmentedSetting
            accessibilityLabel="Measurement unit"
            onChange={updateMeasurementUnit}
            options={unitOptions}
            value={settings.measurementUnit}
          />
        </SettingsRow>
        <SecondaryButton
          accessibilityLabel="Choose glass sizes"
          icon="cup-water"
          label="My glasses"
          onPress={() => router.push('/quick-add-presets')}
        />
        <SettingsRow controlLayout="stacked" icon="weather-sunset-up" label="Start of day">
          <SegmentedSetting
            accessibilityLabel="Start of day"
            onChange={updateStartOfDay}
            options={startOfDayOptions}
            value={settings.startOfDay}
          />
        </SettingsRow>
        <SettingsRow
          icon="translate"
          label="Language"
          supportingText="Uses the device language when translations are available."
          value="System"
        />
      </SettingsSection>

      <SettingsSection
        subtitle="Respect your device while keeping the app readable."
        title="Appearance & feedback"
      >
        <SettingsRow controlLayout="stacked" icon="theme-light-dark" label="Theme">
          <SegmentedSetting
            accessibilityLabel="Theme preference"
            onChange={updateThemePreference}
            options={themeOptions}
            value={settings.themePreference}
          />
        </SettingsRow>
        <SettingsRow
          icon="palette-outline"
          label="Premium themes & icons"
          supportingText="Make Water Reminder feel like you."
          onPress={() => router.push('/premium-settings')}
          value="Explore"
        />
        <SettingsRow
          icon="pause-circle-outline"
          label="Reduce motion"
          supportingText="Keeps transitions quieter across product surfaces."
        >
          <AppSwitch
            accessibilityLabel="Reduce motion"
            onValueChange={updateReduceMotion}
            value={settings.reduceMotion}
          />
        </SettingsRow>
        <SettingsRow
          icon="format-size"
          label="Large text preview"
          supportingText="Hydration should stay readable with larger system text."
          value="Aa"
        />
        <SettingsRow
          icon="water"
          label="Water sounds"
          supportingText="A soft pour when you log water. Respects silent mode and media volume."
        >
          <AppSwitch
            accessibilityLabel="Water sounds"
            onValueChange={updateLogSoundEnabled}
            value={settings.logSoundEnabled}
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection
        subtitle="Anonymous diagnostics never include hydration or Health Connect data."
        title="Privacy"
      >
        <SettingsRow
          icon="chart-box-outline"
          label="Share anonymous diagnostics"
          supportingText="Help improve Water Reminder by sharing anonymous app usage and crash diagnostics. Hydration and Health Connect data are never included."
        >
          <AppSwitch
            accessibilityLabel="Share anonymous diagnostics"
            onValueChange={(enabled) => {
              void updateShareAnonymousDiagnostics(enabled);
            }}
            value={settings.shareAnonymousDiagnostics}
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection
        subtitle="Adjust reminder rhythm, sound, vibration, snooze, and pauses."
        title="Notifications"
      >
        <SettingsRow
          icon="bell-outline"
          label="Reminder Settings"
          onPress={() => {
            router.push('/settings/reminders' as never);
          }}
          supportingText={reminders.preview}
          value={reminders.preferences.enabled ? 'On' : 'Off'}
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
        <PremiumPromotionSettings />
        <EngagementSettings />
      </SettingsSection>

      <View style={styles.sectionGroup}>
        <HealthConnectCard />
      </View>

      <SettingsSection subtitle="Your hydration data stays on this device." title="Data">
        <SettingsRow
          icon="database-outline"
          label="Database size"
          value={dataSummary.databaseSize}
        />
        <SettingsRow
          icon="format-list-numbered"
          label="Total hydration entries"
          value={String(dataSummary.totalEntries)}
        />
        <SettingsRow
          icon="export-variant"
          label="Export database"
          onPress={() => {
            void prepareExport();
          }}
          supportingText="Prepare a local JSON export."
        />
        <SettingsRow
          icon="import"
          label="Import database"
          onPress={() => {
            setImportVisible(true);
          }}
          supportingText="Replace local history from a Water Reminder export."
        />
        <SettingsRow
          destructive
          icon="chart-line"
          label="Reset statistics"
          onPress={confirmResetStatistics}
          supportingText="Clears the local history used by statistics."
        />
        <SettingsRow
          destructive
          icon="trash-can-outline"
          label="Delete all hydration history"
          onPress={confirmDeleteHistory}
          supportingText="Removes every local water log from this device."
        />
      </SettingsSection>

      <SettingsSection
        subtitle="Release information, privacy, and ways to support the app."
        title="About"
      >
        <SettingsRow icon="cellphone" label="Application version" value={appInformation.version} />
        <SettingsRow icon="hammer-wrench" label="Build number" value={appInformation.buildNumber} />
        <SettingsRow
          icon="cellphone-arrow-down"
          label="App updates"
          supportingText="Check for a new version on Google Play."
          onPress={() => router.push('/updates')}
          value="Check"
        />
        <SettingsRow
          icon="shield-lock-outline"
          label="Privacy Policy"
          onPress={showPrivacyPolicy}
          value="View"
        />
        <SettingsRow icon="file-document-outline" label="Terms" onPress={showTerms} value="View" />
        <SettingsRow
          icon="source-branch"
          label="Open Source Licenses"
          onPress={showOpenSourceLicenses}
          value="View"
        />
        {releaseLinks.githubUrl.length > 0 ? (
          <SettingsRow icon="github" label="GitHub" onPress={openGitHub} value="Open" />
        ) : null}
        <SettingsRow
          icon="message-text-outline"
          label="Feedback"
          onPress={openFeedback}
          value="Email"
        />
        <SettingsRow
          icon="star-outline"
          label="Rate App"
          onPress={openRateApp}
          value="Google Play"
        />
      </SettingsSection>

      <ExportModal onClose={clearExport} payload={exportPayload} theme={theme} />
      <ImportModal
        importPayload={importPayload}
        onCancel={() => {
          setImportVisible(false);
          setImportPayload('');
        }}
        onChange={setImportPayload}
        onImport={confirmImport}
        theme={theme}
        visible={importVisible}
      />
    </MochiScreen>
  );
}

function ExportModal({
  onClose,
  payload,
  theme,
}: {
  onClose: () => void;
  payload?: string;
  theme: AppTheme;
}) {
  return (
    <MochiSheet
      actions={<PrimaryButton label="Done" onPress={onClose} style={styles.pill} />}
      onClose={onClose}
      pose="joy"
      subtitle="This local export can be imported again from Settings."
      title="Export ready"
      visible={payload !== undefined}
    >
      <TextInput
        accessibilityLabel="Hydration database export"
        editable={false}
        multiline
        style={[
          styles.payloadInput,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.app.colors.borderSubtle,
            borderRadius: theme.app.radius.md,
            color: theme.app.colors.textPrimary,
            fontSize: theme.app.typography.fontSize.caption,
          },
        ]}
        value={payload}
      />
    </MochiSheet>
  );
}

function ImportModal({
  importPayload,
  onCancel,
  onChange,
  onImport,
  theme,
  visible,
}: {
  importPayload: string;
  onCancel: () => void;
  onChange: (value: string) => void;
  onImport: () => void;
  theme: AppTheme;
  visible: boolean;
}) {
  return (
    <MochiSheet
      actions={
        <View style={styles.modalActions}>
          <View style={styles.modalButton}>
            <SecondaryButton label="Cancel" onPress={onCancel} style={styles.pill} />
          </View>
          <View style={styles.modalButton}>
            <PrimaryButton label="Import" onPress={onImport} style={styles.pill} />
          </View>
        </View>
      }
      dismissOnOutsideTap={false}
      onClose={onCancel}
      subtitle="Import replaces local hydration history on this device."
      title="Import database"
      visible={visible}
    >
      <TextInput
        accessibilityLabel="Water Reminder export JSON"
        multiline
        onChangeText={onChange}
        placeholder="Paste Water Reminder export JSON"
        placeholderTextColor={theme.app.colors.textSecondary}
        style={[
          styles.payloadInput,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.app.colors.borderSubtle,
            borderRadius: theme.app.radius.md,
            color: theme.app.colors.textPrimary,
            fontSize: theme.app.typography.fontSize.caption,
          },
        ]}
        value={importPayload}
      />
    </MochiSheet>
  );
}

const styles = StyleSheet.create({
  goalEditor: {
    gap: 10,
  },
  inlineForm: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  input: {
    borderWidth: 1,
    flex: 1,
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
  },
  modalButton: {
    flex: 1,
  },
  payloadInput: {
    borderWidth: 1,
    maxHeight: 260,
    minHeight: 140,
    padding: 12,
    textAlignVertical: 'top',
  },
  pill: {
    borderRadius: 28,
    minHeight: 54,
  },
  saveButton: {
    minHeight: 52,
    paddingHorizontal: 20,
  },
  sectionGroup: {
    gap: 12,
  },
  statusMessage: {
    fontWeight: '700',
    padding: 12,
    textAlign: 'center',
  },
});
