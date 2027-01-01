import { MochiNavigation } from '@modules/hydration/components/mochi-navigation';
import { useAppReduceMotion } from '@shared/motion/motion-provider';
import { GlassSurface } from '@shared/components/glass-surface';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Text } from '@shared/components/themed-text';
import { useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, FadeInDown, FadeOutDown } from 'react-native-reanimated';

import { MochiHome } from '@modules/hydration/components/mochi';
import { MochiMotion, useHeroVisibility } from '@modules/hydration/components/mochi-river';
import { ScreenTouch } from '@modules/hydration/components/mochi-screen';
import {
  AmountEntryModal,
  QuickAddButton,
  TodayDrinksStrip,
  defaultQuickAddAmountMl,
  useHomeHydration,
  useQuickAddPresets,
} from '@modules/hydration';
import { useOnboardingState } from '@modules/onboarding';
import { CompactReminderCard, useReminders } from '@modules/reminders';
import { useSettingsSnapshot } from '@modules/settings';
import { formatMeasurementAmount } from '@modules/settings/utils/settings-options';
import { useStatisticsPreview } from '@modules/statistics';
import { trackEventSafely } from '@platform/telemetry';
import {
  AppScreen,
  BrandMark,
  MaterialCommunityIcon,
  PrimaryButton,
  SecondaryButton,
  SectionHeader,
} from '@shared/components';
import { usePageWidth } from '@shared/hooks/use-page-width';
import { AnimatedCard } from '@shared/motion';
import type { AppTheme } from '@shared/theme';

export default function HomeScreen() {
  const theme = useTheme<AppTheme>();
  const params = useLocalSearchParams<{ reminderPulse?: string }>();
  const { state } = useOnboardingState();
  const insets = useSafeAreaInsets();
  const pageWidth = usePageWidth();
  const reduceMotion = useAppReduceMotion();
  const settings = useSettingsSnapshot();
  const hero = useHeroVisibility();
  const { presets } = useQuickAddPresets();
  const {
    amountError,
    amountInput,
    amountModal,
    changeAmountInput,
    closeAmountModal,
    confirmDeleteEntry,
    errorMessage,
    guidanceMessage,
    isRefreshing,
    isSaving,
    lastLoggedEntry,
    lastLogFeedback,
    logAmount,
    openCustomAmount,
    openEditEntry,
    refreshHome,
    refreshMessage,
    saveAmount,
    summary,
    undoRecentLog,
  } = useHomeHydration(state.hydrationGoal, state.onboardingCompleted, settings.measurementUnit);
  const reminders = useReminders({
    goalAmount: summary.goalAmount,
    totalAmount: summary.totalAmount,
  });
  const [statisticsRefreshKey, setStatisticsRefreshKey] = useState(0);
  const statisticsPreview = useStatisticsPreview(summary.goalAmount, statisticsRefreshKey);

  const handleRefresh = useCallback(async () => {
    await refreshHome();
    setStatisticsRefreshKey((currentKey) => currentKey + 1);
  }, [refreshHome]);

  useEffect(() => {
    if (!state.onboardingCompleted) {
      router.replace('/onboarding');
    }
  }, [state.onboardingCompleted]);

  if (!state.onboardingCompleted) {
    return (
      <AppScreen style={styles.loadingScreen}>
        <BrandMark size={112} />
      </AppScreen>
    );
  }

  const undoEntering = reduceMotion
    ? undefined
    : FadeInDown.duration(180).easing(Easing.out(Easing.cubic));
  const undoExiting = reduceMotion
    ? undefined
    : FadeOutDown.duration(140).easing(Easing.out(Easing.cubic));
  return (
    <MochiMotion visible={hero.visible && amountModal === undefined}>
      <ScreenTouch>
        <AppScreen
          footer={
            <>
              {/* Down here it never moves the cups while someone is tapping them. */}
              {lastLoggedEntry !== undefined && (
                <Animated.View
                  accessibilityRole="alert"
                  entering={undoEntering}
                  exiting={undoExiting}
                  key={lastLoggedEntry.id}
                  style={[
                    styles.undoBar,
                    { backgroundColor: theme.colors.primary, width: pageWidth - 32 },
                  ]}
                >
                  <MaterialCommunityIcon
                    color={theme.colors.onPrimary}
                    name="check-circle"
                    size={24}
                  />
                  <Text style={[styles.undoCopy, { color: theme.colors.onPrimary }]}>
                    {formatMeasurementAmount(lastLoggedEntry.amount, settings.measurementUnit)}{' '}
                    added
                  </Text>
                  <Pressable
                    accessibilityLabel={`Undo ${lastLoggedEntry.amount} milliliter log`}
                    accessibilityRole="button"
                    onPress={undoRecentLog}
                    style={({ pressed }) => [styles.undoButton, { opacity: pressed ? 0.6 : 1 }]}
                  >
                    <Text style={[styles.undoLabel, { color: theme.colors.onPrimary }]}>Undo</Text>
                  </Pressable>
                </Animated.View>
              )}
              <MochiNavigation active="Today" />
            </>
          }
          bleedTop
          onScroll={hero.onScroll}
          refreshControl={
            <RefreshControl
              accessibilityLabel={isRefreshing ? 'Refreshing hydration data' : 'Pull to refresh'}
              colors={[theme.colors.primary]}
              onRefresh={() => {
                void handleRefresh();
              }}
              progressViewOffset={insets.top}
              progressBackgroundColor={theme.colors.surface}
              refreshing={isRefreshing}
              tintColor={theme.colors.primary}
            />
          }
          scrollable
          style={styles.screen}
        >
          <View onLayout={hero.onLayout} style={styles.heroCard}>
            <MochiHome
              summary={summary}
              feedback={lastLogFeedback}
              unit={settings.measurementUnit}
              reminder={params.reminderPulse}
              onSettings={() => {
                trackEventSafely('settings_opened', { source: 'app' });
                router.push('/settings');
              }}
            />
          </View>

          {errorMessage === undefined ? null : (
            <Text
              accessibilityRole="alert"
              style={[
                styles.error,
                {
                  color: theme.app.colors.statusError,
                  fontSize: theme.app.typography.fontSize.caption,
                  lineHeight: theme.app.typography.lineHeight.caption,
                },
              ]}
            >
              {errorMessage}
            </Text>
          )}

          {refreshMessage === undefined ? null : (
            <Text
              accessibilityRole="alert"
              style={[
                styles.error,
                {
                  color: theme.app.colors.statusWarning,
                  fontSize: theme.app.typography.fontSize.caption,
                  lineHeight: theme.app.typography.lineHeight.caption,
                },
              ]}
            >
              {refreshMessage}
            </Text>
          )}

          <View style={styles.section}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
              }}
            >
              <SectionHeader title="Quick add" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Choose glass sizes"
                onPress={() => router.push('/quick-add-presets')}
                style={({ pressed }) => ({
                  paddingHorizontal: 12,
                  minHeight: 44,
                  justifyContent: 'center',
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <Text style={{ fontWeight: '800', color: theme.colors.primary }}>Edit cups</Text>
              </Pressable>
            </View>
            <FlatList
              accessibilityLabel="Quick add glasses"
              contentContainerStyle={styles.quickAddList}
              data={presets}
              horizontal
              ItemSeparatorComponent={QuickAddSeparator}
              keyExtractor={(preset) => preset.id}
              renderItem={({ item }) => (
                <QuickAddButton
                  disabled={isSaving}
                  measurementUnit={settings.measurementUnit}
                  onPress={() => {
                    void logAmount(item.amountMl, 'quick_add');
                  }}
                  variant={{ amountMl: item.amountMl, type: 'preset' }}
                />
              )}
              showsHorizontalScrollIndicator={false}
            />
            <PrimaryButton
              accessibilityLabel="Add a custom water amount"
              disabled={isSaving}
              icon="plus"
              label="Custom amount"
              style={{
                borderRadius: 28,
                borderBottomWidth: 3,
                borderBottomColor: theme.dark ? '#81a369' : '#213f29',
              }}
              onPress={openCustomAmount}
            />
          </View>

          <CompactReminderCard
            enabled={reminders.preferences.enabled}
            mode={reminders.preferences.mode}
            onPause={(option) => {
              void reminders.pause(option);
            }}
            onResume={reminders.resume}
            onOpenSettings={() => {
              router.push('/settings/reminders' as never);
            }}
            onToggleEnabled={() => {
              void reminders.toggleEnabled();
            }}
            permissionMessage={reminders.permissionMessage}
            preview={reminders.preview}
            status={reminders.status}
            summary={reminders.summary}
          />

          <StatisticsPreviewCard
            currentStreak={statisticsPreview?.currentStreak ?? 0}
            measurementUnit={settings.measurementUnit}
            weeklyAverage={statisticsPreview?.weeklyAverage ?? 0}
          />

          <TodayDrinksStrip
            entries={summary.entries}
            measurementUnit={settings.measurementUnit}
            onAddDefault={() => {
              void logAmount(defaultQuickAddAmountMl, 'quick_add');
            }}
            onDeleteEntry={confirmDeleteEntry}
            onEditEntry={openEditEntry}
            onOpenHistory={() => {
              trackEventSafely('history_opened', { source: 'app' });
              router.navigate('/history');
            }}
            totalAmount={summary.totalAmount}
          />

          <AmountEntryModal
            errorMessage={amountError}
            guidanceMessage={guidanceMessage}
            onCancel={closeAmountModal}
            onChangeAmount={changeAmountInput}
            onSave={() => {
              void saveAmount();
            }}
            saveLabel={amountModal?.mode === 'edit' ? 'Save changes' : 'Log water'}
            title={amountModal?.mode === 'edit' ? 'Edit entry' : 'Custom amount'}
            unitLabel={settings.measurementUnit}
            value={amountInput}
            visible={amountModal !== undefined}
          />
        </AppScreen>
      </ScreenTouch>
    </MochiMotion>
  );
}

function StatisticsPreviewCard({
  currentStreak,
  measurementUnit,
  weeklyAverage,
}: {
  currentStreak: number;
  measurementUnit: 'ml' | 'oz';
  weeklyAverage: number;
}) {
  const theme = useTheme<AppTheme>();

  return (
    <AnimatedCard
      style={[
        styles.statisticsPreview,
        {
          borderRadius: theme.app.radius.lg,
        },
      ]}
    >
      <SectionHeader subtitle="A quiet look at your recent rhythm." title="Insights" />
      <View style={styles.statisticsPreviewMetrics}>
        <Metric label="Current streak" value={`${currentStreak} days`} />
        <Metric
          label="Weekly average"
          value={formatMeasurementAmount(weeklyAverage, measurementUnit)}
        />
      </View>
      <SecondaryButton
        accessibilityLabel="Open hydration statistics"
        icon="chart-line"
        label="View insights"
        onPress={() => {
          trackEventSafely('statistics_opened', { source: 'app' });
          router.navigate('/statistics');
        }}
      />
    </AnimatedCard>
  );
}

type MetricProps = {
  label: string;
  value: string;
};

function Metric({ label, value }: MetricProps) {
  const theme = useTheme<AppTheme>();

  return (
    <GlassSurface
      style={[
        styles.metric,
        {
          borderRadius: theme.app.radius.md,
        },
      ]}
    >
      <Text
        style={[
          styles.metricLabel,
          {
            color: theme.app.colors.textSecondary,
            fontSize: theme.app.typography.fontSize.caption,
            lineHeight: theme.app.typography.lineHeight.caption,
          },
        ]}
      >
        {label}
      </Text>
      <Text
        style={[
          styles.metricValue,
          {
            color: theme.app.colors.textPrimary,
            fontSize: theme.app.typography.fontSize.subtitle,
            lineHeight: theme.app.typography.lineHeight.subtitle,
          },
        ]}
      >
        {value}
      </Text>
    </GlassSurface>
  );
}

function QuickAddSeparator() {
  return <View style={styles.quickAddSeparator} />;
}

const styles = StyleSheet.create({
  error: { textAlign: 'center' },
  heroCard: { gap: 0 },
  loadingScreen: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  metric: {
    borderWidth: 1,
    flexBasis: 150,
    flexGrow: 1,
    gap: 4,
    minWidth: 0,
    paddingHorizontal: 12,
    paddingVertical: 14,
  },
  metricLabel: {
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  metricValue: {
    fontWeight: '800',
  },

  quickAddList: {
    paddingVertical: 6,
    paddingRight: 0,
  },
  quickAddSeparator: {
    width: 12,
  },
  screen: {
    gap: 16,
    paddingHorizontal: 16,
    paddingTop: 0,
  },
  section: {
    gap: 6,
  },
  statisticsPreview: {
    borderWidth: 1,
    gap: 14,
    padding: 18,
  },
  statisticsPreviewMetrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  undoBar: {
    alignItems: 'center',
    alignSelf: 'center',
    borderRadius: 18,
    flexDirection: 'row',
    gap: 12,
    marginBottom: 8,
    paddingLeft: 16,
  },
  undoButton: {
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 18,
  },
  undoCopy: {
    flex: 1,
    fontWeight: '700',
  },
  undoLabel: {
    fontWeight: '800',
    textDecorationLine: 'underline',
  },
});
