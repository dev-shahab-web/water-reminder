import { StyleSheet, View } from 'react-native';
import { Text } from '@shared/components/themed-text';
import { useTheme } from 'react-native-paper';

import { IconButton, MaterialCommunityIcon, SectionHeader } from '@shared/components';
import { AnimatedCard } from '@shared/motion';
import type { AppTheme } from '@shared/theme';
import type { MeasurementUnit } from '@modules/settings';
import { formatMeasurementAmount } from '@modules/settings/utils/settings-options';

import type { HydrationEntry } from '../../types';
import { formatEntryTime } from '../../utils/date';

type HistoryEntryListProps = {
  entries: readonly HydrationEntry[];
  measurementUnit: MeasurementUnit;
  onDeleteEntry: (entry: HydrationEntry) => void;
  onEditEntry: (entry: HydrationEntry) => void;
};

const sourceLabels: Record<HydrationEntry['source'], string> = {
  custom: 'Custom amount',
  edit: 'Edited',
  health_connect: 'Health Connect',
  quick_add: 'Quick add',
  widget: 'Widget',
  wear_os: 'Watch',
};

const sourceIcons = {
  custom: 'cup-water',
  edit: 'pencil-outline',
  health_connect: 'heart-pulse',
  quick_add: 'water',
  widget: 'view-dashboard-outline',
  wear_os: 'watch-variant',
} as const satisfies Record<HydrationEntry['source'], string>;

export function HistoryEntryList({
  entries,
  measurementUnit,
  onDeleteEntry,
  onEditEntry,
}: HistoryEntryListProps) {
  const theme = useTheme<AppTheme>();

  return (
    <View style={styles.section}>
      <SectionHeader subtitle={`${entries.length} entries for this day.`} title="Entries" />
      <View style={styles.list}>
        {entries.map((entry) => (
          <AnimatedCard
            key={entry.id}
            style={[
              styles.item,
              {
                borderRadius: theme.app.radius.md,
              },
            ]}
          >
            <View style={[styles.icon, { backgroundColor: theme.colors.primaryContainer }]}>
              <MaterialCommunityIcon
                color={theme.colors.primary}
                name={sourceIcons[entry.source]}
                size={22}
              />
            </View>
            <View style={styles.copy}>
              <Text
                style={[
                  styles.amount,
                  {
                    color: theme.app.colors.textPrimary,
                    fontSize: theme.app.typography.fontSize.subtitle,
                    lineHeight: theme.app.typography.lineHeight.subtitle,
                  },
                ]}
              >
                {formatMeasurementAmount(entry.amount, measurementUnit)}
              </Text>
              <Text
                style={[
                  styles.meta,
                  {
                    color: theme.app.colors.textSecondary,
                    fontSize: theme.app.typography.fontSize.caption,
                    lineHeight: theme.app.typography.lineHeight.caption,
                  },
                ]}
              >
                {formatEntryTime(entry.timestamp)} · {sourceLabels[entry.source]}
              </Text>
            </View>
            <View style={styles.actions}>
              <IconButton
                accessibilityLabel={`Edit ${formatMeasurementAmount(entry.amount, measurementUnit)} entry`}
                icon="pencil-outline"
                onPress={() => {
                  onEditEntry(entry);
                }}
              />
              <IconButton
                accessibilityLabel={`Delete ${formatMeasurementAmount(
                  entry.amount,
                  measurementUnit,
                )} entry`}
                icon="trash-can-outline"
                onPress={() => {
                  onDeleteEntry(entry);
                }}
              />
            </View>
          </AnimatedCard>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  amount: {
    fontWeight: '800',
  },
  copy: {
    flexBasis: 120,
    flexGrow: 1,
    flexShrink: 1,
    gap: 3,
  },
  icon: {
    alignItems: 'center',
    borderRadius: 16,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  item: {
    alignItems: 'center',
    borderWidth: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    padding: 14,
  },
  list: {
    gap: 10,
  },
  meta: {},
  section: {
    gap: 14,
  },
});
