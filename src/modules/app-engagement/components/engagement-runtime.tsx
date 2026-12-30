import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { showDialog } from '@shared/dialog/dialog-service';
import { usePathname } from 'expo-router';
import { logger } from '@core/logger';
import { getOnboardingState } from '@modules/onboarding/repository/onboarding-storage';
import { MochiSheet } from '@modules/hydration/components/mochi-sheet';
import { SecondaryButton } from '@shared/components';
import { UpdateCard } from './update-card';
import {
  checkForAppUpdate,
  getEngagementSnapshot,
  initializeEngagement,
  performAppUpdate,
  shouldPromptForUpdate,
  snoozeUpdatePrompt,
  subscribeEngagement,
} from '../services/engagement-service';

export function EngagementRuntime() {
  const pathname = usePathname();
  const { update, checking, busy } = useSyncExternalStore(
    subscribeEngagement,
    getEngagementSnapshot,
    getEngagementSnapshot,
  );
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const refresh = async () => {
      try {
        await initializeEngagement();
        if (getOnboardingState().onboardingCompleted) await checkForAppUpdate();
      } catch (error) {
        logger.warn('Unable to initialize app update checks.', { error });
      }
    };
    void refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      setForeground(state === 'active');
      if (state === 'active') void refresh();
    });
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    // Also enroll immediately after onboarding finishes without an app restart.
    if (pathname === '/')
      void initializeEngagement()
        .then(() => checkForAppUpdate())
        .catch(() => undefined);
  }, [pathname]);
  useEffect(() => {
    if (!foreground || !['downloading', 'installing'].includes(update.state)) return;
    const interval = setInterval(() => {
      void checkForAppUpdate();
    }, 10_000);
    return () => clearInterval(interval);
  }, [foreground, update.state]);
  const visible =
    foreground &&
    !busy &&
    (pathname === '/' || pathname === '/settings') &&
    getOnboardingState().onboardingCompleted &&
    shouldPromptForUpdate(update);
  const later = () => snoozeUpdatePrompt(update);
  const start = async () => {
    later();
    try {
      await performAppUpdate();
    } catch {
      showDialog('Update unavailable', 'Please try again from Settings → App updates.');
    }
  };
  return (
    <MochiSheet
      actions={
        <SecondaryButton
          testID="app-update-later"
          label="Maybe later"
          onPress={later}
          style={{ borderRadius: 28 }}
        />
      }
      closeLabel="Maybe later"
      onClose={later}
      pose="joy"
      visible={visible}
    >
      <UpdateCard
        embedded
        update={update}
        checking={checking}
        busy={busy}
        onUpdate={() => {
          void start();
        }}
      />
    </MochiSheet>
  );
}
