import {
  SdkAvailabilityStatus,
  getGrantedPermissions,
  getChanges,
  deleteRecordsByUuids,
  getSdkStatus,
  initialize,
  insertRecords,
  readRecords,
  requestPermission,
  revokeAllPermissions,
  type HealthConnectRecord,
  type Permission,
} from 'react-native-health-connect';

import type {
  ExternalHydrationRecord,
  HealthDataAvailability,
  HealthDataPermissionState,
  HealthDataService,
  HealthWriteResult,
  HydrationWriteRecord,
  ReadHydrationOptions,
} from './health-data-types';

const hydrationPermissions: Permission[] = [
  { accessType: 'read', recordType: 'Hydration' },
  { accessType: 'write', recordType: 'Hydration' },
];

const hasPermission = (permissions: readonly Permission[], expected: Permission): boolean => {
  return permissions.some(
    (permission) =>
      permission.accessType === expected.accessType &&
      permission.recordType === expected.recordType,
  );
};

const toPermissionState = (permissions: readonly Permission[]): HealthDataPermissionState => {
  const readGranted = hasPermission(permissions, hydrationPermissions[0]);
  const writeGranted = hasPermission(permissions, hydrationPermissions[1]);

  return {
    canRequest: true,
    granted: readGranted && writeGranted,
    readGranted,
    writeGranted,
  };
};

const unavailablePermissionState: HealthDataPermissionState = {
  canRequest: false,
  granted: false,
  readGranted: false,
  writeGranted: false,
};

const isNativeModuleUnavailableError = (error: unknown): boolean => {
  if (!(error instanceof Error)) {
    return false;
  }

  return (
    error.message.includes("doesn't seem to be linked") ||
    error.message.includes('is not available') ||
    error.message.includes('NativeModule') ||
    error.message.includes('not linked')
  );
};

const ensureInitialized = async (): Promise<boolean> => {
  const availability = await healthDataService.getAvailability();

  if (availability !== 'available') {
    return false;
  }

  try {
    return await initialize();
  } catch (error) {
    if (isNativeModuleUnavailableError(error)) {
      return false;
    }

    throw error;
  }
};

type NativeHydration = Awaited<ReturnType<typeof readRecords<'Hydration'>>>['records'][number];

const normalizeHydration = (records: NativeHydration[]): ExternalHydrationRecord[] => {
  return records
    .filter((record) => record.metadata?.id !== undefined)
    .map((record) => ({
      amountMl: Math.round(record.volume.inMilliliters),
      clientRecordId: record.metadata?.clientRecordId ?? undefined,
      dataOrigin: record.metadata?.dataOrigin ?? undefined,
      endTime: record.endTime,
      healthConnectRecordId: record.metadata?.id ?? '',
      lastModifiedTime: record.metadata?.lastModifiedTime ?? undefined,
      startTime: record.startTime,
    }))
    .filter((record) => record.amountMl > 0 && record.healthConnectRecordId.length > 0);
};

export const healthDataService: HealthDataService = {
  deleteHydration: async (recordIds, clientRecordIds): Promise<void> => {
    if (!(await ensureInitialized())) {
      throw new Error('Health Connect is not available.');
    }
    if (recordIds.length > 0 || clientRecordIds.length > 0) {
      await deleteRecordsByUuids('Hydration', recordIds, clientRecordIds);
    }
  },
  getAvailability: async (): Promise<HealthDataAvailability> => {
    let status: Awaited<ReturnType<typeof getSdkStatus>>;

    try {
      status = await getSdkStatus();
    } catch (error) {
      if (isNativeModuleUnavailableError(error)) {
        return 'unavailable';
      }

      throw error;
    }

    if (status === SdkAvailabilityStatus.SDK_AVAILABLE) {
      return 'available';
    }

    if (status === SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) {
      return 'provider_update_required';
    }

    return 'unavailable';
  },

  getPermissionState: async (): Promise<HealthDataPermissionState> => {
    const initialized = await ensureInitialized();

    if (!initialized) {
      return unavailablePermissionState;
    }

    try {
      const permissions = (await getGrantedPermissions()).filter(
        (permission): permission is Permission => 'recordType' in permission,
      );

      return toPermissionState(permissions);
    } catch (error) {
      if (isNativeModuleUnavailableError(error)) {
        return unavailablePermissionState;
      }

      throw error;
    }
  },

  requestPermissions: async (): Promise<HealthDataPermissionState> => {
    const initialized = await ensureInitialized();

    if (!initialized) {
      return unavailablePermissionState;
    }

    try {
      const permissions = (await requestPermission(hydrationPermissions)).filter(
        (permission): permission is Permission => 'recordType' in permission,
      );

      return toPermissionState(permissions);
    } catch (error) {
      if (isNativeModuleUnavailableError(error)) {
        return unavailablePermissionState;
      }

      throw error;
    }
  },

  readHydrationChanges: async (token) => {
    if (!(await ensureInitialized())) throw new Error('Health Connect is not available.');
    const records = new Map<string, ExternalHydrationRecord>();
    const deleted = new Set<string>();
    let needsSnapshot = !token;
    let cursor = token;
    for (;;) {
      const page = await getChanges({ recordTypes: ['Hydration'], changesToken: cursor });
      if (page.changesTokenExpired) {
        if (!cursor || needsSnapshot) throw new Error('Invalid Health Connect changes token.');
        cursor = undefined;
        needsSnapshot = true;
        records.clear();
        deleted.clear();
        continue;
      }
      // The native changes bridge returns read-format volumes for this hydration-only token.
      for (const record of normalizeHydration(
        page.upsertionChanges.map((change) => change.record as unknown as NativeHydration),
      )) {
        deleted.delete(record.healthConnectRecordId);
        records.set(record.healthConnectRecordId, record);
      }
      for (const { recordId } of page.deletionChanges) {
        records.delete(recordId);
        deleted.add(recordId);
      }
      if (!page.nextChangesToken || (page.hasMore && cursor === page.nextChangesToken)) {
        throw new Error('Invalid Health Connect changes page.');
      }
      cursor = page.nextChangesToken;
      if (!page.hasMore)
        return {
          token: cursor,
          needsSnapshot,
          records: [...records.values()],
          deletedIds: [...deleted],
        };
    }
  },

  readHydration: async ({
    endTime,
    startTime,
  }: ReadHydrationOptions): Promise<ExternalHydrationRecord[]> => {
    const initialized = await ensureInitialized();

    if (!initialized) {
      throw new Error('Health Connect is not available.');
    }

    const records: Awaited<ReturnType<typeof readRecords<'Hydration'>>>['records'] = [];
    let pageToken: string | undefined;
    do {
      const response = await readRecords('Hydration', {
        ascendingOrder: true,
        pageToken,
        timeRangeFilter: {
          endTime,
          operator: 'between',
          startTime,
        },
      });
      records.push(...response.records);
      pageToken = response.pageToken || undefined;
    } while (pageToken !== undefined);

    return normalizeHydration(records);
  },

  revokeOrDisconnect: async (): Promise<void> => {
    try {
      await revokeAllPermissions();
    } catch (error) {
      if (isNativeModuleUnavailableError(error)) {
        return;
      }

      throw error;
    }
  },

  writeHydration: async (records: HydrationWriteRecord[]): Promise<HealthWriteResult> => {
    const initialized = await ensureInitialized();

    if (!initialized) {
      throw new Error('Health Connect is not available.');
    }
    if (records.length === 0) {
      return { recordIds: [] };
    }

    const healthRecords: HealthConnectRecord[] = records.map((record) => ({
      endTime: record.endTime,
      metadata: {
        clientRecordId: record.clientRecordId,
        clientRecordVersion: record.clientRecordVersion ?? 0,
        recordingMethod: 3,
      },
      recordType: 'Hydration',
      startTime: record.startTime,
      volume: {
        unit: 'milliliters',
        value: record.amountMl,
      },
    }));

    return { recordIds: await insertRecords(healthRecords) };
  },
};
