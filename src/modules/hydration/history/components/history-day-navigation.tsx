import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from 'react-native-paper';

import { IconButton, SecondaryButton } from '@shared/components';
import { Text } from '@shared/components/themed-text';
import type { AppTheme } from '@shared/theme';

import { addLocalDays, formatHistoryDate, isFutureDay, isToday } from '../../utils/date';
import { getWeekDays } from '../utils/week';

type HistoryDateProps = {
  onSelectDate: (date: Date) => void;
  selectedDate: Date;
};

/** Monday to Sunday around the selected day, drawn over Mochi's river. */
export function HistoryWeekStrip({ onSelectDate, selectedDate }: HistoryDateProps) {
  const { colors } = useTheme<AppTheme>();

  return (
    <View
      style={[styles.strip, { backgroundColor: colors.background, borderColor: colors.outline }]}
    >
      {getWeekDays(selectedDate).map((day) => {
        const selected = day.toDateString() === selectedDate.toDateString();
        const future = isFutureDay(day);
        const color = selected ? colors.onPrimary : colors.onSurface;

        return (
          <Pressable
            key={day.toDateString()}
            accessibilityLabel={new Intl.DateTimeFormat(undefined, {
              day: 'numeric',
              month: 'long',
              weekday: 'long',
            }).format(day)}
            accessibilityRole="button"
            accessibilityState={{ disabled: future, selected }}
            disabled={future}
            onPress={() => {
              if (!selected) onSelectDate(day);
            }}
            style={({ pressed }) => [
              styles.day,
              selected && { backgroundColor: colors.primary },
              { opacity: future ? 0.4 : pressed ? 0.6 : 1 },
            ]}
          >
            <Text
              maxFontSizeMultiplier={1.3}
              numberOfLines={1}
              style={[styles.weekday, { color: selected ? color : colors.onSurfaceVariant }]}
            >
              {new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(day)}
            </Text>
            <Text maxFontSizeMultiplier={1.3} style={[styles.dayNumber, { color }]}>
              {day.getDate()}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function HistoryDayNavigation({ onSelectDate, selectedDate }: HistoryDateProps) {
  const { colors } = useTheme<AppTheme>();
  const selectedIsToday = isToday(selectedDate);
  const [monday] = getWeekDays(selectedDate);
  const nextWeekIsFuture = isFutureDay(addLocalDays(monday, 7));

  return (
    <View style={styles.row}>
      <Text accessibilityRole="header" style={[styles.date, { color: colors.onSurface }]}>
        {formatHistoryDate(selectedDate)}
      </Text>
      {selectedIsToday ? null : (
        <SecondaryButton
          accessibilityLabel="Go to today"
          label="Today"
          onPress={() => onSelectDate(new Date())}
          style={styles.today}
        />
      )}
      <IconButton
        accessibilityLabel="Previous week"
        icon="chevron-left"
        onPress={() => onSelectDate(addLocalDays(selectedDate, -7))}
        style={styles.round}
      />
      <IconButton
        accessibilityLabel="Next week"
        disabled={nextWeekIsFuture}
        icon="chevron-right"
        onPress={() => onSelectDate(addLocalDays(selectedDate, 7))}
        style={styles.round}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  date: { flex: 1, fontSize: 24, fontWeight: '900', letterSpacing: -0.5 },
  day: {
    alignItems: 'center',
    borderRadius: 18,
    flex: 1,
    gap: 1,
    justifyContent: 'center',
    minHeight: 54,
  },
  dayNumber: { fontSize: 17, fontWeight: '900' },
  round: { borderRadius: 26 },
  row: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  strip: {
    borderRadius: 24,
    borderWidth: 1,
    flexDirection: 'row',
    marginHorizontal: 16,
    padding: 5,
  },
  today: { borderRadius: 26, minHeight: 48, paddingHorizontal: 16, paddingVertical: 8 },
  weekday: { fontSize: 12, fontWeight: '700' },
});
