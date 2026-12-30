import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@shared/components/themed-text';
import { Icon } from 'react-native-paper';

import { useAppSelector } from '@state/store/hooks';
import { MochiOtter } from '@modules/hydration/components/mochi-otter';
import { usePremiumStyle, type PremiumColors } from './premium-style';

export function PremiumBanner() {
  const { colors, styles } = usePremiumStyle(createStyles);
  const access = useAppSelector((state) => state.premium.access);
  const active = access.active;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={active ? 'Manage Water Reminder Plus' : 'Explore Water Reminder Plus'}
      onPress={() => router.push(active ? '/premium-settings' : '/paywall')}
      style={({ pressed }) => [styles.banner, { opacity: pressed ? 0.8 : 1 }]}
    >
      <View style={styles.icon}>
        <MochiOtter motion={false} pose="joy" size={68} />
      </View>
      <View style={styles.copy}>
        <Text style={styles.label}>WATER REMINDER PLUS</Text>
        <Text style={styles.title}>
          {active ? 'Your Plus, your way.' : 'Make every sip yours.'}
        </Text>
        <Text style={styles.subtitle}>
          {active ? 'Explore your premium features' : 'Widgets, beautiful themes & more'}
        </Text>
      </View>
      <Icon source="arrow-right" color={colors.accent} size={22} />
    </Pressable>
  );
}

const createStyles = (colors: PremiumColors) =>
  StyleSheet.create({
    banner: {
      backgroundColor: colors.selected,
      padding: 16,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: colors.border,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    icon: { height: 68, width: 68 },
    copy: { flex: 1, gap: 5 },
    label: { color: colors.accent, fontSize: 10, letterSpacing: 1.4, fontWeight: '800' },
    title: { color: colors.text, fontSize: 19, fontWeight: '900', letterSpacing: -0.4 },
    subtitle: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  });
