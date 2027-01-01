import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import { useAppDispatch, useAppSelector } from '@state/store/hooks';
import { loadTodayHydration } from '@modules/hydration';
import {
  getOnboardingState,
  setHydrationGoal,
} from '@modules/onboarding/repository/onboarding-storage';
import { useReminders } from '@modules/reminders';
import { refreshHydrationWidgets } from '@modules/widgets';
import { queueBestEffortHealthConnectSync } from '@modules/health-connect/services/health-connect-sync-service';
import { trackEvent } from '@platform/telemetry';

import {
  exportHydrationDatabase,
  formatDatabaseSize,
  getSettingsDataSummary,
  importHydrationDatabase,
  deleteHydrationHistory,
} from '../services/settings-data-service';
import {
  getAppInformation,
  getGoalAmountInMilliliters,
  getGoalAmountInUnit,
  saveMeasurementUnit,
  saveReduceMotion,
  saveLogSoundEnabled,
  saveShareAnonymousDiagnostics,
  saveStartOfDay,
  saveThemePreference,
  sendTestReminderNotification,
} from '../services/settings-service';
import { getSettingsState, subscribeToSettings } from '../storage/settings-storage';
import type { MeasurementUnit, ThemePreference } from '../types';

export const useSettingsSnapshot = () => {
  return useSyncExternalStore(subscribeToSettings, getSettingsState, getSettingsState);
};

export const useSettings = () => {
  const settings = useSettingsSnapshot();
  const dispatch = useAppDispatch();
  const entries = useAppSelector((state) => state.hydration.entries);
  const [goalAmountMl, setGoalAmountMl] = useState(() => getOnboardingState().hydrationGoal);
  const [dataSummary, setDataSummary] = useState({
    databaseSizeBytes: 0,
    totalEntries: 0,
  });
  const [exportPayload, setExportPayload] = useState<string | undefined>();
  const [statusMessage, setStatusMessage] = useState<string | undefined>();
  const [isBusy, setIsBusy] = useState(false);
  const totalAmount = useMemo(
    () => entries.reduce((total, entry) => total + entry.amount, 0),
    [entries],
  );
  const reminders = useReminders({
    goalAmount: goalAmountMl,
    totalAmount,
  });

  const refreshDataSummary = useCallback(async () => {
    const summary = await getSettingsDataSummary();
    setDataSummary(summary);
  }, []);

  useEffect(() => {
    void dispatch(loadTodayHydration());
    let isMounted = true;

    const loadSummary = async () => {
      const summary = await getSettingsDataSummary();

      if (isMounted) {
        setDataSummary(summary);
      }
    };

    void loadSummary();

    return () => {
      isMounted = false;
    };
  }, [dispatch]);

  const updateThemePreference = useCallback(async (themePreference: ThemePreference) => {
    saveThemePreference(themePreference);
    await refreshHydrationWidgets('settings_changed');
  }, []);

  const updateMeasurementUnit = useCallback(async (measurementUnit: MeasurementUnit) => {
    saveMeasurementUnit(measurementUnit);
    await refreshHydrationWidgets('settings_changed');
  }, []);

  const updateReduceMotion = useCallback((reduceMotion: boolean) => {
    saveReduceMotion(reduceMotion);
  }, []);

  const updateLogSoundEnabled = useCallback((enabled: boolean) => {
    saveLogSoundEnabled(enabled);
  }, []);

  const updateShareAnonymousDiagnostics = useCallback(
    async (shareAnonymousDiagnostics: boolean) => {
      await saveShareAnonymousDiagnostics(shareAnonymousDiagnostics);
    },
    [],
  );

  const updateStartOfDay = useCallback((startOfDay: string) => {
    saveStartOfDay(startOfDay);
  }, []);

  const updateGoalAmount = useCallback(
    async (amountInCurrentUnit: number) => {
      const nextGoal = getGoalAmountInMilliliters(amountInCurrentUnit, settings.measurementUnit);
      const nextState = setHydrationGoal(nextGoal);
      setGoalAmountMl(nextState.hydrationGoal);
      setStatusMessage('Daily goal updated.');
      await refreshHydrationWidgets('goal_changed');
    },
    [settings.measurementUnit],
  );

  const prepareExport = useCallback(async () => {
    setIsBusy(true);
    trackEvent('export_started', { source: 'app' });
    try {
      const payload = await exportHydrationDatabase();
      setExportPayload(payload);
      setStatusMessage('Your local export is ready.');
      trackEvent('export_completed', { result: 'success', source: 'app' });
    } finally {
      setIsBusy(false);
    }
  }, []);

  const importDatabase = useCallback(
    async (payload: string) => {
      setIsBusy(true);
      trackEvent('import_started', { source: 'app' });
      try {
        const count = await importHydrationDatabase(payload);
        setExportPayload(undefined);
        setStatusMessage(`${count} entries imported.`);
        await refreshDataSummary();
        await dispatch(loadTodayHydration()).unwrap();
        await refreshHydrationWidgets('database_import');
        void queueBestEffortHealthConnectSync();
        trackEvent('import_completed', { result: 'success', source: 'app' });
      } finally {
        setIsBusy(false);
      }
    },
    [dispatch, refreshDataSummary],
  );

  const resetHistory = useCallback(async () => {
    setIsBusy(true);
    try {
      await deleteHydrationHistory();
      setStatusMessage('Hydration history reset.');
      await refreshDataSummary();
      await dispatch(loadTodayHydration()).unwrap();
      await refreshHydrationWidgets('history_reset');
      void queueBestEffortHealthConnectSync();
    } finally {
      setIsBusy(false);
    }
  }, [dispatch, refreshDataSummary]);

  const sendTestNotification = useCallback(async () => {
    setIsBusy(true);
    try {
      const didSchedule = await sendTestReminderNotification();
      setStatusMessage(
        didSchedule
          ? reminders.preferences.mode === 'active'
            ? 'On its way. It pops up in a few seconds.'
            : 'On its way. Gentle reminders are silent: swipe down from the top to see it.'
          : 'Test reminder could not be scheduled right now.',
      );
    } catch (error) {
      setStatusMessage(
        error instanceof Error ? error.message : 'Test reminder could not be scheduled.',
      );
    } finally {
      setIsBusy(false);
    }
  }, [reminders.preferences.mode]);

  return {
    appInformation: getAppInformation(),
    clearExport: () => {
      setExportPayload(undefined);
    },
    dataSummary: {
      databaseSize: formatDatabaseSize(dataSummary.databaseSizeBytes),
      totalEntries: dataSummary.totalEntries,
    },
    exportPayload,
    goalAmountInUnit: getGoalAmountInUnit(goalAmountMl, settings.measurementUnit),
    importDatabase,
    isBusy,
    prepareExport,
    refreshDataSummary,
    reminders,
    resetHistory,
    sendTestNotification,
    settings,
    statusMessage,
    updateGoalAmount,
    updateMeasurementUnit,
    updateReduceMotion,
    updateLogSoundEnabled,
    updateShareAnonymousDiagnostics,
    updateStartOfDay,
    updateThemePreference,
  };
};
