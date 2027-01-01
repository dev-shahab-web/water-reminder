import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from 'react-native-paper';
import { PaperMaterialCommunityIcon } from '@shared/components/material-community-icon';
import { Text } from '@shared/components/themed-text';
import { usePageWidth } from '@shared/hooks/use-page-width';
import type { AppTheme } from '@shared/theme';
import { trackEventSafely } from '@platform/telemetry';

const tabs = [
  { title: 'Today', icon: 'water', path: '/', label: 'Today' },
  { title: 'History', icon: 'history', path: '/history', label: 'Open hydration history' },
  { title: 'Insights', icon: 'chart-bar', path: '/statistics', label: 'Open hydration statistics' },
] as const;

export function MochiNavigation({ active }: { active: (typeof tabs)[number]['title'] }) {
  const theme = useTheme<AppTheme>();

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          backgroundColor: theme.colors.background,
          borderColor: theme.colors.outline,
        },
      ]}
    >
      <View style={[styles.tabs, { maxWidth: usePageWidth() }]}>
        {tabs.map((tab) => {
          const selected = active === tab.title;
          const color = selected ? theme.colors.onPrimaryContainer : theme.colors.onSurfaceVariant;
          return (
            <Pressable
              key={tab.path}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={tab.label}
              onPress={() => {
                if (selected) return;
                if (tab.title === 'History') trackEventSafely('history_opened', { source: 'app' });
                if (tab.title === 'Insights')
                  trackEventSafely('statistics_opened', { source: 'app' });
                router.navigate(tab.path);
              }}
              style={({ pressed }) => [
                styles.tab,
                { opacity: pressed ? 0.7 : 1 },
                selected && { backgroundColor: theme.colors.primaryContainer },
              ]}
            >
              <PaperMaterialCommunityIcon name={tab.icon} size={22} color={color} />
              <Text style={{ color, fontSize: 13, fontWeight: selected ? '800' : '600' }}>
                {tab.title}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  bar: { borderTopWidth: StyleSheet.hairlineWidth },
  tabs: {
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    width: '100%',
  },
  tab: {
    flex: 1,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: 23,
    paddingVertical: 4,
  },
});
