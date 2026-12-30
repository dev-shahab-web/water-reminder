import { getStorage } from '@platform/storage';

import type { HealthConnectSyncStatus } from '../types';

export const healthConnectStorageKeys = {
  token: 'hydrationChangesToken',
  lastError: 'healthConnectLastError',
  lastSyncIso: 'healthConnectLastSyncIso',
  lastSyncStatus: 'healthConnectLastSyncStatus',
} as const;

const isSyncStatus = (value: string | undefined): value is HealthConnectSyncStatus => {
  return value === 'idle' || value === 'syncing' || value === 'success' || value === 'error';
};

export const getHealthConnectSyncMetadata = (): {
  token?: string;
  lastError?: string;
  lastSyncIso?: string;
  lastSyncStatus: HealthConnectSyncStatus;
} => {
  const storage = getStorage();
  const lastSyncStatus = storage.getString(healthConnectStorageKeys.lastSyncStatus);

  return {
    token: storage.getString(healthConnectStorageKeys.token),
    lastError: storage.getString(healthConnectStorageKeys.lastError),
    lastSyncIso: storage.getString(healthConnectStorageKeys.lastSyncIso),
    lastSyncStatus: isSyncStatus(lastSyncStatus) ? lastSyncStatus : 'idle',
  };
};

export const setHealthConnectSyncSuccess = (lastSyncIso: string, token?: string): void => {
  const storage = getStorage();

  if (token) storage.set(healthConnectStorageKeys.token, token);
  storage.set(healthConnectStorageKeys.lastSyncIso, lastSyncIso);
  storage.set(healthConnectStorageKeys.lastSyncStatus, 'success');
  storage.remove(healthConnectStorageKeys.lastError);
};

export const setHealthConnectSyncError = (message: string): void => {
  const storage = getStorage();

  storage.set(healthConnectStorageKeys.lastSyncStatus, 'error');
  storage.set(healthConnectStorageKeys.lastError, message);
};

export const clearHealthConnectSyncMetadata = (): void => {
  const storage = getStorage();

  storage.remove(healthConnectStorageKeys.lastError);
  storage.remove(healthConnectStorageKeys.token);
  storage.remove(healthConnectStorageKeys.lastSyncIso);
  storage.set(healthConnectStorageKeys.lastSyncStatus, 'idle');
};
