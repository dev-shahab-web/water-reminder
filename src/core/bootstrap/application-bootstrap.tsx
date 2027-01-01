import * as SplashScreen from 'expo-splash-screen';
import { type PropsWithChildren, useEffect, useState } from 'react';
import { StyleSheet, View, useColorScheme } from 'react-native';

import { logger } from '@core/logger';
import { initializeDatabase } from '@platform/database';
import { initializeNotifications } from '@platform/notifications';
import { initializeStorage } from '@platform/storage';
import { initializeTelemetry, recordHandledError } from '@platform/telemetry';
import { registerReminderHydrationEffects } from '@modules/reminders/services/reminder-hydration-effects';
import { refreshHydrationWidgets } from '@modules/widgets';
import { MochiOpening, openingColors } from '@modules/hydration/components/mochi-opening';
import { setOpeningCovers } from '@shared/motion/opening';

import { getOpeningPace, type OpeningPace } from './opening-pace';

SplashScreen.preventAutoHideAsync().catch((error: unknown) => {
  logger.warn('Unable to prevent splash screen auto hide.', { error });
});

const hideSystemSplash = () => {
  SplashScreen.hideAsync().catch((error: unknown) => {
    logger.warn('Unable to hide the splash screen.', { error });
  });
};

export function ApplicationBootstrap({ children }: PropsWithChildren) {
  const [opening, setOpening] = useState<'waiting' | OpeningPace>('waiting');
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';

  useEffect(() => {
    let isMounted = true;

    const bootstrap = async () => {
      try {
        initializeStorage();
        registerReminderHydrationEffects();
        await Promise.all([initializeDatabase(), initializeNotifications()]);
        await initializeTelemetry();
        void refreshHydrationWidgets('bootstrap');
        logger.info('Application bootstrap completed.');
      } catch (error) {
        logger.error('Application bootstrap failed.', { error });
        recordHandledError('database_initialization_failed', error, {
          database_ready: false,
          source: 'app',
        });
      } finally {
        const pace = await getOpeningPace().catch(() => undefined);
        if (isMounted) {
          setOpeningCovers(pace !== undefined);
          setOpening(pace);
        }
      }
    };

    void bootstrap();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    // The opening takes over by itself. Without it, wait until the app is really there.
    if (opening !== undefined) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(hideSystemSplash);
    });
    return () => cancelAnimationFrame(frame);
  }, [opening]);

  if (opening === 'waiting') {
    // The system's splash screen still covers this and has the same color.
    return (
      <View
        accessibilityLabel="Loading Water Reminder"
        accessibilityRole="progressbar"
        style={[styles.container, { backgroundColor: openingColors[scheme] }]}
      />
    );
  }

  return (
    <View style={styles.container}>
      {children}
      {opening !== undefined && (
        <MochiOpening
          onCovered={hideSystemSplash}
          onDone={() => setOpening(undefined)}
          onLeave={() => setOpeningCovers(false)}
          pace={opening}
          scheme={scheme}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ container: { flex: 1 } });
