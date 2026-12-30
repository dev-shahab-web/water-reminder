import { useEffect, useSyncExternalStore } from 'react';
import { showDialog } from '@shared/dialog/dialog-service';
import { Text } from '@shared/components/themed-text';
import { router } from 'expo-router';
import { MochiScreen } from '@modules/hydration/components/mochi-screen';
import { useTheme } from 'react-native-paper';
import type { AppTheme } from '@shared/theme';
import { UpdateCard } from '../components/update-card';
import {
  checkForAppUpdate,
  getEngagementSnapshot,
  openPlayStore,
  performAppUpdate,
  subscribeEngagement,
} from '../services/engagement-service';

export function UpdatesScreen() {
  const theme = useTheme<AppTheme>();
  const { update, checking, busy } = useSyncExternalStore(
    subscribeEngagement,
    getEngagementSnapshot,
    getEngagementSnapshot,
  );
  useEffect(() => {
    void checkForAppUpdate();
  }, []);
  const start = async () => {
    try {
      await performAppUpdate();
    } catch {
      showDialog('Update unavailable', 'Please try again, or update from Google Play.');
    }
  };
  return (
    <MochiScreen
      message={update.state === 'up-to-date' ? 'All fresh and ready!' : 'Anything new for us?'}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/settings'))}
      title="App updates"
    >
      <UpdateCard
        update={update}
        checking={checking}
        busy={busy}
        onUpdate={() => {
          void start();
        }}
        onCheck={() => {
          void checkForAppUpdate();
        }}
        onStore={() => {
          void openPlayStore().catch(() =>
            showDialog(
              'Store unavailable',
              'Please open Google Play and search for Water Reminder.',
            ),
          );
        }}
      />
      <Text style={{ color: theme.app.colors.textSecondary, lineHeight: 21 }}>
        Update availability may vary by device and rollout. Google Play handles the download and
        installation.
      </Text>
    </MochiScreen>
  );
}
