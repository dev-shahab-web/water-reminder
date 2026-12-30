import { MochiNavigation } from '@modules/hydration/components/mochi-navigation';
import { MochiScreen } from '../../components/mochi-screen';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AmountEntryModal } from '@modules/hydration';
import { useOnboardingState } from '@modules/onboarding';
import { useSettingsSnapshot } from '@modules/settings';
import { PrimaryButton, SectionHeader } from '@shared/components';
import { EmptyState, SkeletonCard } from '@shared/motion';

import type { MochiPose } from '../../components/mochi-rig';
import { HistoryDayNavigation, HistoryWeekStrip } from '../components/history-day-navigation';
import { HistoryDaySummary } from '../components/history-day-summary';
import { HistoryEntryList } from '../components/history-entry-list';
import { useHydrationHistory } from '../hooks/use-hydration-history';
import { isToday } from '../../utils/date';

export function HistoryScreen() {
  const params = useLocalSearchParams<{ date?: string }>();
  const { state } = useOnboardingState();
  const settings = useSettingsSnapshot();
  const history = useHydrationHistory(state.hydrationGoal, settings.measurementUnit, params.date);

  const ready = history.status === 'ready';
  const mochi: { message: string; pose: MochiPose } =
    ready && history.entries.length > 0
      ? history.summary.remainingAmount === 0
        ? { message: 'What a lovely day!', pose: 'joy' }
        : { message: 'Every sip counts.', pose: 'rest' }
      : { message: 'Our little water diary.', pose: 'rest' };

  const renderContent = () => {
    if (history.status === 'loading') {
      return (
        <View
          accessibilityLabel="Loading hydration history"
          accessibilityRole="progressbar"
          style={styles.state}
        >
          <SkeletonCard rows={2} />
          <SkeletonCard rows={3} />
        </View>
      );
    }

    if (history.status === 'error') {
      return (
        <View style={styles.state}>
          <SectionHeader
            subtitle="Your saved hydration history should remain on this device."
            title={history.errorMessage ?? "We couldn't load this day."}
          />
          <PrimaryButton
            label="Retry"
            onPress={() => {
              void history.loadSelectedDate();
            }}
          />
        </View>
      );
    }

    if (history.entries.length === 0) {
      return (
        <View style={styles.state}>
          <EmptyState
            actionLabel="Go to Home"
            message={getEmptySubtitle({
              hasAnyEntries: history.hasAnyEntries,
              selectedIsToday: isToday(history.selectedDate),
            })}
            onAction={() => {
              router.navigate('/');
            }}
            title={getEmptyTitle({
              hasAnyEntries: history.hasAnyEntries,
              selectedIsToday: isToday(history.selectedDate),
            })}
            variant="history"
          />
        </View>
      );
    }

    return (
      <>
        <HistoryDaySummary measurementUnit={settings.measurementUnit} summary={history.summary} />
        <HistoryEntryList
          entries={history.entries}
          measurementUnit={settings.measurementUnit}
          onDeleteEntry={history.confirmDeleteEntry}
          onEditEntry={history.openEditEntry}
        />
      </>
    );
  };

  return (
    <MochiScreen
      footer={<MochiNavigation active="History" />}
      heroContent={
        <HistoryWeekStrip onSelectDate={history.goToDate} selectedDate={history.selectedDate} />
      }
      message={mochi.message}
      paused={history.editModalVisible}
      pose={mochi.pose}
      size="regular"
      title="History"
    >
      <HistoryDayNavigation onSelectDate={history.goToDate} selectedDate={history.selectedDate} />

      {renderContent()}

      <AmountEntryModal
        errorMessage={history.amountError}
        guidanceMessage={history.guidanceMessage}
        onCancel={history.closeEditEntry}
        onChangeAmount={history.changeEditAmount}
        onSave={() => {
          void history.saveEditEntry();
        }}
        saveLabel="Save changes"
        title="Edit entry"
        unitLabel={settings.measurementUnit}
        value={history.editAmountValue}
        visible={history.editModalVisible}
      />
    </MochiScreen>
  );
}

type EmptyCopyInput = {
  hasAnyEntries: boolean;
  selectedIsToday: boolean;
};

function getEmptyTitle({ hasAnyEntries, selectedIsToday }: EmptyCopyInput): string {
  if (!hasAnyEntries) {
    return 'No history yet.';
  }

  return selectedIsToday ? 'No water logged yet today.' : 'No entries on this day.';
}

function getEmptySubtitle({ hasAnyEntries, selectedIsToday }: EmptyCopyInput): string {
  if (!hasAnyEntries) {
    return 'Your logged days will appear here after you start tracking.';
  }

  return selectedIsToday
    ? "Add your first drink to start today's progress."
    : 'Try another day or return to today.';
}

const styles = StyleSheet.create({
  state: {
    gap: 16,
  },
});
