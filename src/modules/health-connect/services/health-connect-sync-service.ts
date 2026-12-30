import { logger } from '@core/logger';
import { healthDataService, type ExternalHydrationRecord } from '@platform/health';
import { awaitDatabaseReady } from '@platform/database';
import { trackEventSafely } from '@platform/telemetry';
import { refreshHydrationWidgets } from '@modules/widgets';
import {
  addHydrationEntry,
  updateImportedHydration,
  removeImportedHydration,
  getHealthConnectWritableEntries,
  getHealthConnectDeletions,
  markHealthConnectDeletionSynced,
  hasHydrationEntryForHealthConnectRecord,
  markHydrationEntriesSyncedToHealthConnect,
} from '@modules/hydration/repository/hydration-repository';

import {
  clearHealthConnectSyncMetadata,
  getHealthConnectSyncMetadata,
  setHealthConnectSyncError,
  setHealthConnectSyncSuccess,
} from '../storage/health-connect-storage';
import type { HealthConnectState, HealthConnectSyncResult } from '../types';

const initialSyncWindowDays = 365;
const friendlySyncUnavailableMessage = 'Health sync is temporarily unavailable. Try again.';
const bestEffortSyncDelayMs = 500;

let activeSyncPromise: Promise<HealthConnectSyncResult> | null = null;
let queuedBestEffortSyncPromise: Promise<void> | null = null;
let bestEffortSyncRequested = false;
const hydrationSyncListeners = new Set<() => void>();

export const subscribeToHealthConnectHydrationChanges = (listener: () => void): (() => void) => {
  hydrationSyncListeners.add(listener);
  return () => {
    hydrationSyncListeners.delete(listener);
  };
};

const getDefaultPermissionState = () => ({
  canRequest: false,
  granted: false,
  readGranted: false,
  writeGranted: false,
});

const getSyncStartIso = (lastSyncIso?: string): string => {
  const start = new Date(lastSyncIso ?? Date.now() - initialSyncWindowDays * 24 * 60 * 60 * 1000);

  if (lastSyncIso !== undefined) {
    start.setDate(start.getDate() - 1);
  }

  return start.toISOString();
};

const getEndTimeForEntry = (timestamp: string): string => {
  return new Date(new Date(timestamp).getTime() + 60 * 1000).toISOString();
};

const getImportedId = (record: ExternalHydrationRecord): string => {
  return `health_connect_${record.healthConnectRecordId.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
};

export const getHealthConnectState = async (): Promise<HealthConnectState> => {
  const availability = await healthDataService.getAvailability();
  const permissionState =
    availability === 'available'
      ? await healthDataService.getPermissionState()
      : getDefaultPermissionState();
  const metadata = getHealthConnectSyncMetadata();

  return {
    availability,
    lastError: metadata.lastError,
    lastSyncIso: metadata.lastSyncIso,
    lastSyncStatus: metadata.lastSyncStatus,
    permissionState,
  };
};

export const requestHealthConnectPermissions = async (): Promise<HealthConnectState> => {
  const availability = await healthDataService.getAvailability();

  if (availability !== 'available') {
    return getHealthConnectState();
  }

  await healthDataService.requestPermissions();

  return getHealthConnectState();
};

export const connectHealthConnect = async (): Promise<HealthConnectSyncResult | undefined> => {
  const state = await requestHealthConnectPermissions();

  if (!state.permissionState.granted) {
    return undefined;
  }

  await awaitDatabaseReady();
  trackEventSafely('health_connect_connected', { connected: true, source: 'app' });
  return syncHealthConnectWithReadyDatabase();
};

export const disconnectHealthConnect = async (): Promise<HealthConnectState> => {
  await healthDataService.revokeOrDisconnect();
  clearHealthConnectSyncMetadata();
  trackEventSafely('health_connect_disconnected', { connected: false, source: 'app' });

  return getHealthConnectState();
};

export const syncHealthConnect = async (): Promise<HealthConnectSyncResult> => {
  return runExclusiveHealthConnectSync({ awaitDatabaseReadiness: true });
};

export const syncHealthConnectIfConnected = async (): Promise<
  HealthConnectSyncResult | undefined
> => {
  const state = await getHealthConnectState();

  if (state.availability !== 'available' || !state.permissionState.granted) {
    return undefined;
  }

  return syncHealthConnect();
};

export const queueBestEffortHealthConnectSync = (): Promise<void> => {
  bestEffortSyncRequested = true;
  if (queuedBestEffortSyncPromise) {
    return queuedBestEffortSyncPromise;
  }

  queuedBestEffortSyncPromise = new Promise<void>((resolve) => {
    setTimeout(resolve, bestEffortSyncDelayMs);
  })
    .then(async () => {
      do {
        bestEffortSyncRequested = false;
        // A running sync may have read its rows before this drink was logged.
        // Wait for it, then take a fresh database snapshot for this request.
        await activeSyncPromise?.catch(() => undefined);
        try {
          await syncHealthConnectIfConnected();
        } catch (error: unknown) {
          logHealthConnectSyncError(error);
        }
      } while (bestEffortSyncRequested);
    })
    .finally(() => {
      queuedBestEffortSyncPromise = null;
    });

  return queuedBestEffortSyncPromise;
};

const syncHealthConnectWithReadyDatabase = async (): Promise<HealthConnectSyncResult> => {
  return runExclusiveHealthConnectSync({ awaitDatabaseReadiness: false });
};

const runExclusiveHealthConnectSync = async ({
  awaitDatabaseReadiness,
}: {
  awaitDatabaseReadiness: boolean;
}): Promise<HealthConnectSyncResult> => {
  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  activeSyncPromise = performHealthConnectSync({ awaitDatabaseReadiness });

  try {
    return await activeSyncPromise;
  } finally {
    activeSyncPromise = null;
  }
};

const performHealthConnectSync = async ({
  awaitDatabaseReadiness,
}: {
  awaitDatabaseReadiness: boolean;
}): Promise<HealthConnectSyncResult> => {
  try {
    trackEventSafely('health_connect_sync_started', { source: 'app' });
    const state = await getHealthConnectState();

    if (state.availability !== 'available') {
      throw new Error('Health Connect is not available.');
    }

    if (!state.permissionState.granted) {
      throw new Error('Health Connect hydration permission is not granted.');
    }

    if (awaitDatabaseReadiness) {
      await awaitDatabaseReady();
    }

    const nowIso = new Date().toISOString();
    const localEntries = await getHealthConnectWritableEntries();
    const writableRecords = localEntries.map((entry) => ({
      amountMl: entry.amount,
      clientRecordId: entry.healthConnectClientRecordId ?? entry.id,
      clientRecordVersion: new Date(entry.updatedAt).getTime(),
      endTime: getEndTimeForEntry(entry.timestamp),
      startTime: entry.timestamp,
    }));
    const writeResult = await healthDataService.writeHydration(writableRecords);
    await markHydrationEntriesSyncedToHealthConnect(
      writeResult.recordIds
        .map((healthConnectRecordId, index) => ({
          healthConnectRecordId,
          id: localEntries[index]?.id ?? '',
          syncedAt: nowIso,
          exportedUpdatedAt: localEntries[index]?.updatedAt ?? '',
          exportedClientRecordId:
            localEntries[index]?.healthConnectClientRecordId ?? localEntries[index]?.id ?? '',
        }))
        .filter((update) => update.id.length > 0),
    );

    // Read after exporting: a drink can be removed while its export is in flight.
    // Deleting by client ID also covers a record whose remote ID was not saved yet.
    const deletions = await getHealthConnectDeletions();
    for (const deletion of deletions.filter((item) => item.pending === 1)) {
      if (deletion.deleteRemote === 1) {
        await healthDataService.deleteHydration(
          deletion.recordId ? [deletion.recordId] : [],
          deletion.clientRecordId ? [deletion.clientRecordId] : [],
        );
      }
      await markHealthConnectDeletionSynced(deletion.entryId);
    }

    // Acquire a cursor before the initial snapshot so concurrent edits are replayed.
    const changes = await healthDataService.readHydrationChanges?.(
      getHealthConnectSyncMetadata().token,
    );
    const externalRecords =
      changes && !changes.needsSnapshot
        ? changes.records
        : await healthDataService.readHydration({
            endTime: changes ? new Date().toISOString() : nowIso,
            startTime: getSyncStartIso(changes ? undefined : state.lastSyncIso),
          });
    for (const id of changes?.deletedIds ?? []) await removeImportedHydration(id);
    let importedCount = 0;
    let skippedCount = 0;

    for (const record of externalRecords) {
      // Client IDs are assigned independently by each writer. Only our own
      // can identify a local entry before the remote UUID has been saved.
      const fromOtherApp = !!record.dataOrigin && record.dataOrigin !== 'com.shahab.waterreminder';
      const clientRecordId = fromOtherApp ? undefined : record.clientRecordId;
      // Re-read to catch a deletion made while the Health Connect read was pending.
      const tombstones = await getHealthConnectDeletions();
      if (
        tombstones.some(
          (item) =>
            item.recordId === record.healthConnectRecordId ||
            (clientRecordId !== undefined && item.clientRecordId === clientRecordId),
        )
      ) {
        skippedCount += 1;
        continue;
      }
      const alreadyExists = await hasHydrationEntryForHealthConnectRecord({
        clientRecordId,
        healthConnectRecordId: record.healthConnectRecordId,
      });

      if (alreadyExists) {
        if (fromOtherApp) {
          await updateImportedHydration(
            record.healthConnectRecordId,
            record.amountMl,
            record.startTime,
            nowIso,
          );
        }
        skippedCount += 1;
        continue;
      }

      await addHydrationEntry({
        amount: record.amountMl,
        healthConnectClientRecordId: clientRecordId,
        healthConnectDataOrigin: record.dataOrigin,
        healthConnectRecordId: record.healthConnectRecordId,
        healthConnectSyncedAt: nowIso,
        id: getImportedId(record),
        source: 'health_connect',
        timestamp: record.startTime,
      });
      importedCount += 1;
    }

    setHealthConnectSyncSuccess(nowIso, changes?.token);
    await refreshHydrationWidgets('health_connect_sync');
    hydrationSyncListeners.forEach((listener) => listener());
    trackEventSafely('health_connect_sync_completed', { result: 'success', source: 'app' });

    return {
      importedCount,
      skippedCount,
      writtenCount: writeResult.recordIds.length,
    };
  } catch (error) {
    setHealthConnectSyncError(getFriendlyHealthConnectSyncError(error));
    trackEventSafely('health_connect_sync_failed', { result: 'failed', source: 'app' });
    logHealthConnectSyncError(error);
    throw error;
  }
};

export const getFriendlyHealthConnectSyncError = (error: unknown): string => {
  const message = error instanceof Error ? error.message : '';

  if (message === 'Health Connect is not available.') {
    return 'Health Connect is not available on this device.';
  }

  if (message === 'Health Connect hydration permission is not granted.') {
    return 'Hydration permission is needed to sync.';
  }

  return friendlySyncUnavailableMessage;
};

const logHealthConnectSyncError = (error: unknown): void => {
  if (process.env.NODE_ENV !== 'production') {
    logger.warn('Health Connect sync failed.', { error });
  }
};
