import { Stack, router, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';

import { showDialog } from '@shared/dialog/dialog-service';
import { useTheme } from 'react-native-paper';

import { handleReminderNotificationResponse } from '@modules/reminders';
import { MochiDialogHost } from '@modules/hydration/components/mochi-sheet';
import { HydrationFeedback } from '@modules/hydration/components/hydration-feedback';
import type { AppTheme } from '@shared/theme';
import {
  addNotificationResponseListener,
  isDefaultNotificationAction,
} from '@platform/notifications';
import { trackEventSafely, trackScreen } from '@platform/telemetry';
import { useAppDispatch } from '@state/store/hooks';
import { useAppReduceMotion } from '@shared/motion/motion-provider';
import { isPremiumNotification } from '@platform/notifications/premium-notification';
import { hasPremiumAccess } from '@modules/premium/services/premium-service';
import { EngagementRuntime } from '@modules/app-engagement/components/engagement-runtime';

/** On its own, so a new page does not draw the whole shell again. */
function ScreenTracker() {
  const pathname = usePathname();
  useEffect(() => {
    trackScreen(pathname);
  }, [pathname]);
  return null;
}

export function AppShell() {
  const theme = useTheme<AppTheme>();
  const dispatch = useAppDispatch();
  const reduceMotion = useAppReduceMotion();

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(theme.app.colors.surfaceBase);
  }, [theme.app.colors.surfaceBase]);

  useEffect(() => {
    const subscription = addNotificationResponseListener(async (response) => {
      try {
        if (isPremiumNotification(response.data)) {
          if (isDefaultNotificationAction(response.actionIdentifier))
            router.push(hasPremiumAccess() ? '/premium-settings' : '/paywall');
          return;
        }
        const result = await handleReminderNotificationResponse({ dispatch, response });
        if (
          result === 'ignored' ||
          result === 'dismissed' ||
          result === 'duplicate' ||
          result === 'snoozed'
        ) {
          return;
        }

        trackEventSafely('notification_clicked', { source: 'notification' });
        // Back to the Today that is already open, never a second one on top.
        router.dismissTo({
          pathname: '/',
          params: {
            reminderPulse: String(Date.now()),
          },
        });
      } catch (error) {
        showDialog(
          'Reminder action failed',
          error instanceof Error ? error.message : 'Please try again.',
        );
        throw error;
      }
    });

    return () => {
      subscription.remove();
    };
  }, [dispatch]);

  return (
    <>
      <ScreenTracker />
      <HydrationFeedback />
      <EngagementRuntime />
      <MochiDialogHost />
      <Stack
        screenOptions={{
          animation: reduceMotion ? 'none' : 'slide_from_right',
          contentStyle: {
            backgroundColor: theme.app.colors.surfaceBase,
          },
          headerShown: false,
        }}
      />
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
    </>
  );
}
