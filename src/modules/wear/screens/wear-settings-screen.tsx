import { useCallback, useState } from 'react';
import { useFocusEffect, router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { useTheme } from 'react-native-paper';
import { PrimaryButton, SecondaryButton } from '@shared/components';
import { Text } from '@shared/components/themed-text';
import { GlassSurface } from '@shared/components/glass-surface';
import type { AppTheme } from '@shared/theme';
import { MochiScreen } from '@modules/hydration/components/mochi-screen';
import { usePremiumAccess } from '@modules/premium/hooks/use-premium-access';
import { getWearStatus, type WearStatus } from '@platform/wear/wear-native-module';
import { refreshHydrationWidgets } from '@modules/widgets';

export function WearSettingsScreen() {
  const theme = useTheme<AppTheme>();
  const access = usePremiumAccess();
  const [status, setStatus] = useState<WearStatus>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setMessage('');
      void getWearStatus()
        .then((next) => {
          if (active) setStatus(next);
        })
        .catch(() => {
          if (active) setStatus({ available: false, connectedWatches: 0 });
        });
      return () => {
        active = false;
      };
    }, []),
  );
  const sync = async (requestUpdate: boolean) => {
    setBusy(true);
    try {
      // Refresh already requests watch sync after writing the shared state.
      if (requestUpdate) await refreshHydrationWidgets('settings_changed');
      const next = await getWearStatus();
      setStatus(next);
      setMessage(
        !next.available
          ? 'Check Google Play services and try again.'
          : next.connectedWatches > 0
            ? requestUpdate
              ? 'Sync requested. Your watch will update shortly.'
              : 'Your watch is connected.'
            : 'Open Water Reminder on your paired watch, then try again.',
      );
    } catch {
      setMessage(
        'Couldn’t reach your watch. Your saved drinks are safe; try again when it reconnects.',
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <MochiScreen
      message="I fit on your wrist, too!"
      onBack={() => router.back()}
      title="On your wrist"
    >
      <GlassSurface style={styles.card}>
        <Text style={[styles.cardTitle, { color: theme.colors.primary }]}>
          Water Reminder for Wear OS
        </Text>
        <Text style={{ color: theme.colors.onSurface, lineHeight: 22 }}>
          See your daily progress, log a glass, and undo a recent drink. Your goal, units, quick
          amounts and theme follow your phone.
        </Text>
        <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.onSurfaceVariant }}>
          {status && !status.available
            ? 'Watch connection unavailable'
            : status?.connectedWatches
              ? `Connected · ${status.watchName ?? 'Wear OS watch'}`
              : 'Waiting for your watch'}
        </Text>
      </GlassSurface>
      <GlassSurface style={styles.card}>
        <Text style={[styles.cardTitle, { color: theme.colors.onSurface }]}>
          Connect once. Keep your rhythm.
        </Text>
        {[
          'Pair your Wear OS watch using its companion app.',
          'Install Water Reminder on your watch, then open it on both devices.',
          'Keep Plus active on your phone. Verified access carries over to your watch for up to 24 hours offline.',
        ].map((step, index) => (
          <Text key={step} style={{ color: theme.colors.onSurfaceVariant, lineHeight: 22 }}>
            {index + 1}. {step}
          </Text>
        ))}
        <Text style={{ color: theme.colors.onSurfaceVariant, lineHeight: 22 }}>
          Drinks saved while disconnected sync when your devices reconnect. Add the Daily hydration
          tile or a progress complication from your watch face settings.
        </Text>
      </GlassSurface>
      {access ? (
        <PrimaryButton
          label={busy ? 'Syncing…' : 'Sync watch'}
          accessibilityLabel="Sync watch"
          icon="sync"
          disabled={busy}
          onPress={() => {
            void sync(true);
          }}
        />
      ) : (
        <PrimaryButton
          label="Explore Plus"
          accessibilityLabel="Explore Plus"
          onPress={() => router.push('/paywall')}
        />
      )}
      <SecondaryButton
        label="Check connection"
        accessibilityLabel="Check watch connection"
        disabled={busy}
        onPress={() => {
          void sync(false);
        }}
      />
      {!!message && (
        <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.onSurfaceVariant }}>
          {message}
        </Text>
      )}
    </MochiScreen>
  );
}
const styles = StyleSheet.create({
  card: { padding: 20, gap: 14 },
  cardTitle: { fontSize: 19, fontWeight: '700' },
});
