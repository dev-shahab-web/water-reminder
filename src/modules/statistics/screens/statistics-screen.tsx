import { MochiNavigation } from '@modules/hydration/components/mochi-navigation';
import { MochiScreen } from '@modules/hydration/components/mochi-screen';
import { StyleSheet, View } from 'react-native';

import { useOnboardingState } from '@modules/onboarding';
import { useSettingsSnapshot } from '@modules/settings';
import type { MeasurementUnit } from '@modules/settings';
import { formatMeasurementAmount } from '@modules/settings/utils/settings-options';
import { GlassSurface, PrimaryButton, SectionHeader } from '@shared/components';
import { SkeletonCard } from '@shared/motion';

import { InsightList } from '../components/insight-list';
import { MonthlyHeatmap } from '../components/monthly-heatmap';
import { StatCard } from '../components/stat-card';
import { WeeklyBarChart } from '../components/weekly-bar-chart';
import { useStatisticsDashboard } from '../hooks/use-statistics-dashboard';
import type { DailyHydrationTotal, StatisticsDashboardData } from '../types/statistics';
import { formatHour } from '../utils/insights';

export function StatisticsScreen() {
  const { state } = useOnboardingState();
  const settings = useSettingsSnapshot();
  const statistics = useStatisticsDashboard(state.hydrationGoal);

  const data = statistics.data;
  const failed = statistics.status === 'error';
  const goalReached = data !== undefined && data.today.totalAmount >= state.hydrationGoal;

  // One screen for every state, so Mochi and the river are only built once.
  return (
    <MochiScreen
      footer={<MochiNavigation active="Insights" />}
      message={
        failed
          ? 'Let’s try that again.'
          : data === undefined
            ? 'Let me look…'
            : goalReached
              ? 'We did it today!'
              : 'Look how far we’ve come.'
      }
      pose={failed ? 'comfort' : goalReached ? 'joy' : 'hello'}
      size="regular"
      title="Insights"
    >
      {failed ? (
        <>
          <SectionHeader
            subtitle="Your hydration logs should remain safely on this device."
            title={statistics.errorMessage ?? "We couldn't load statistics."}
          />
          <PrimaryButton label="Retry" onPress={statistics.retry} />
        </>
      ) : data === undefined ? (
        <>
          <SkeletonCard rows={2} />
          <SkeletonCard rows={4} />
        </>
      ) : (
        <StatisticsDashboard
          data={data}
          goalAmount={state.hydrationGoal}
          measurementUnit={settings.measurementUnit}
        />
      )}
    </MochiScreen>
  );
}

function StatisticsDashboard({
  data,
  goalAmount,
  measurementUnit,
}: {
  data: StatisticsDashboardData;
  goalAmount: number;
  measurementUnit: MeasurementUnit;
}) {
  return (
    <>
      <Section title="Today's summary">
        <View style={styles.cardGrid}>
          <StatCard
            label="Current"
            value={formatMeasurementAmount(data.today.totalAmount, measurementUnit)}
          />
          <StatCard label="Goal" value={formatMeasurementAmount(goalAmount, measurementUnit)} />
          <StatCard
            label="Remaining"
            value={formatMeasurementAmount(
              Math.max(goalAmount - data.today.totalAmount, 0),
              measurementUnit,
            )}
          />
          <StatCard label="Complete" value={`${Math.round(data.today.percentComplete * 100)}%`} />
        </View>
      </Section>

      <Section title="Streaks">
        <View style={styles.cardGrid}>
          <StatCard label="Current streak" value={`${data.streaks.currentStreak} days`} />
          <StatCard label="Longest streak" value={`${data.streaks.longestStreak} days`} />
          <StatCard label="Goals reached" value={`${data.daysGoalAchieved} days`} />
        </View>
      </Section>

      <Section title="Weekly overview">
        <GlassSurface style={styles.chartCard}>
          <WeeklyBarChart
            goalAmount={goalAmount}
            measurementUnit={measurementUnit}
            points={data.weeklyTotals}
          />
        </GlassSurface>
      </Section>

      <Section title="Monthly overview">
        <GlassSurface style={styles.chartCard}>
          <MonthlyHeatmap points={data.monthlyTotals} />
        </GlassSurface>
      </Section>

      <Section title="Summary insights">
        <View style={styles.cardGrid}>
          <StatCard
            label="Average intake"
            value={formatMeasurementAmount(data.averageIntake, measurementUnit)}
          />
          <StatCard label="Average complete" value={`${data.averageCompletionPercent}%`} />
          <StatCard label="Best day" value={formatDayValue(data.bestDay, measurementUnit)} />
          <StatCard
            label="Lowest logged day"
            value={formatDayValue(data.worstDay, measurementUnit)}
          />
          <StatCard
            label="Usual hour"
            value={
              data.mostCommonDrinkingHour === undefined
                ? 'More data needed'
                : formatHour(data.mostCommonDrinkingHour)
            }
          />
        </View>
        <InsightList insights={data.insights} />
      </Section>
    </>
  );
}

function Section({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <View style={styles.section}>
      <SectionHeader title={title} />
      {children}
    </View>
  );
}

function formatDayValue(
  day: DailyHydrationTotal | undefined,
  measurementUnit: MeasurementUnit,
): string {
  return day === undefined
    ? 'More data needed'
    : formatMeasurementAmount(day.totalAmount, measurementUnit);
}

const styles = StyleSheet.create({
  chartCard: {
    padding: 18,
  },
  cardGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  section: {
    gap: 14,
  },
});
