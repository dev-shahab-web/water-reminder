import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { showDialog } from '@shared/dialog/dialog-service';

import { playDeleteConfirmationHaptic, playErrorHaptic } from '@platform/haptics';
import { useAppDispatch, useAppSelector } from '@state/store/hooks';
import type { MeasurementUnit } from '@modules/settings';
import {
  formatMeasurementAmount,
  getMeasurementValue,
  ouncesToMilliliters,
} from '@modules/settings/utils/settings-options';

import {
  getHydrationEntriesForDate,
  hasAnyHydrationEntries,
} from '../../repository/hydration-repository';
import { editHydrationEntry, removeHydrationEntry } from '../../state/hydration-slice';
import type { HydrationEntry } from '../../types';
import { getDateFromLocalDateKey, getLocalDateKey, isFutureDay } from '../../utils/date';
import { calculateHydrationSummary } from '../../utils/summary';

const maxSingleEntryAmount = 5000;
const largeEntryAmount = 1500;

type HistoryStatus = 'error' | 'loading' | 'ready';

type EditState = {
  entry: HydrationEntry;
  value: string;
};

export const useHydrationHistory = (
  goalAmount: number,
  measurementUnit: MeasurementUnit,
  initialDateKey?: string,
) => {
  const dispatch = useAppDispatch();
  // Widget, watch and Health Connect updates also invalidate the open day.
  const latestEntries = useAppSelector((state) => state.hydration.entries);
  const [selectedDate, setSelectedDate] = useState(() =>
    getDateFromLocalDateKey(initialDateKey ?? getLocalDateKey()),
  );
  const [entries, setEntries] = useState<HydrationEntry[]>([]);
  const [hasAnyEntries, setHasAnyEntries] = useState(false);
  const [status, setStatus] = useState<HistoryStatus>('loading');
  const [errorMessage, setErrorMessage] = useState<string | undefined>();
  const [editState, setEditState] = useState<EditState | undefined>();
  const [amountError, setAmountError] = useState<string | undefined>();

  const selectedDateKey = getLocalDateKey(selectedDate);

  const request = useRef(0);
  const load = useCallback(async (date: Date) => {
    request.current += 1;
    const id = request.current;
    try {
      const [nextEntries, anyEntries] = await Promise.all([
        getHydrationEntriesForDate(date),
        hasAnyHydrationEntries(),
      ]);
      if (id !== request.current) return;
      // The same drinks again are no reason to draw the list again.
      setEntries((current) =>
        JSON.stringify(current) === JSON.stringify(nextEntries) ? current : nextEntries,
      );
      setHasAnyEntries(anyEntries);
      setErrorMessage(undefined);
      setStatus('ready');
    } catch {
      if (id !== request.current) return;
      setStatus('error');
      setErrorMessage("We couldn't load this day.");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- State is set once the rows are read.
    void load(selectedDate);
    return () => {
      // Nothing that is still on its way may arrive after this.
      request.current += 1;
    };
  }, [latestEntries, load, selectedDate]);

  // The screen stays open behind the other tabs. Coming back rereads the day quietly, and
  // starts at today again once a new day has begun.
  const seenOn = useRef<string>(undefined);
  const shownDate = useRef(selectedDate);
  useEffect(() => {
    shownDate.current = selectedDate;
  }, [selectedDate]);
  useFocusEffect(
    useCallback(() => {
      const today = getLocalDateKey();
      if (seenOn.current !== undefined && seenOn.current !== today) setSelectedDate(new Date());
      else if (seenOn.current !== undefined) void load(shownDate.current);
      seenOn.current = today;
    }, [load]),
  );

  const loadSelectedDate = useCallback(() => {
    setStatus('loading');
    setErrorMessage(undefined);
    void load(selectedDate);
  }, [load, selectedDate]);

  const summary = useMemo(
    () => calculateHydrationSummary(entries, goalAmount),
    [entries, goalAmount],
  );

  const goToDate = useCallback((date: Date) => {
    setStatus('loading');
    setSelectedDate(isFutureDay(date) ? new Date() : date);
  }, []);

  const openEditEntry = useCallback(
    (entry: HydrationEntry) => {
      setAmountError(undefined);
      setEditState({
        entry,
        value: String(getMeasurementValue(entry.amount, measurementUnit)),
      });
    },
    [measurementUnit],
  );

  const closeEditEntry = useCallback(() => {
    setEditState(undefined);
  }, []);

  const changeEditAmount = useCallback(
    (value: string) => {
      setEditState((currentState) =>
        currentState === undefined
          ? currentState
          : {
              ...currentState,
              value:
                measurementUnit === 'oz'
                  ? value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1')
                  : value.replace(/\D/g, ''),
            },
      );
      setAmountError(undefined);
    },
    [measurementUnit],
  );

  const validateEditAmount = useCallback((): number | undefined => {
    const parsedAmount = Number.parseFloat(editState?.value ?? '');

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setAmountError('Enter an amount greater than zero.');
      void playErrorHaptic();
      return undefined;
    }

    const amountMl =
      measurementUnit === 'oz' ? ouncesToMilliliters(parsedAmount) : Math.round(parsedAmount);

    if (amountMl > maxSingleEntryAmount) {
      setAmountError('That is more than one entry can log.');
      void playErrorHaptic();
      return undefined;
    }

    setAmountError(undefined);
    return amountMl;
  }, [editState?.value, measurementUnit]);

  const saveEditEntry = useCallback(async () => {
    if (editState === undefined) {
      return;
    }

    const amount = validateEditAmount();

    if (amount === undefined) {
      return;
    }

    try {
      await dispatch(editHydrationEntry({ amount, id: editState.entry.id })).unwrap();
      setEditState(undefined);
      loadSelectedDate();
    } catch {
      setAmountError("We couldn't save that. Please try again.");
      await playErrorHaptic();
    }
  }, [dispatch, editState, loadSelectedDate, validateEditAmount]);

  const confirmDeleteEntry = useCallback(
    (entry: HydrationEntry) => {
      showDialog(
        'Delete this entry?',
        entry.healthConnectDataOrigin &&
          entry.healthConnectDataOrigin !== 'com.shahab.waterreminder'
          ? 'This removes the drink from Water Reminder only. The original stays in Health Connect.'
          : `${formatMeasurementAmount(entry.amount, measurementUnit)} will be removed from this day.`,
        [
          {
            style: 'cancel',
            text: 'Keep it',
          },
          {
            onPress: async () => {
              try {
                await dispatch(removeHydrationEntry(entry.id)).unwrap();
                await playDeleteConfirmationHaptic();
                loadSelectedDate();
              } catch {
                setErrorMessage("We couldn't delete that entry. Please try again.");
                await playErrorHaptic();
              }
            },
            style: 'destructive',
            text: 'Delete',
          },
        ],
      );
    },
    [dispatch, loadSelectedDate, measurementUnit],
  );

  const editAmountMl =
    measurementUnit === 'oz'
      ? ouncesToMilliliters(Number.parseFloat(editState?.value ?? '0'))
      : Number.parseFloat(editState?.value ?? '0');
  const externalOrigin = editState?.entry.healthConnectDataOrigin;
  const guidanceMessage =
    editAmountMl > largeEntryAmount
      ? 'That looks high for one drink. Save it only if it is right.'
      : externalOrigin && externalOrigin !== 'com.shahab.waterreminder'
        ? 'This edit changes your Water Reminder copy only.'
        : undefined;

  return {
    amountError,
    changeEditAmount,
    closeEditEntry,
    confirmDeleteEntry,
    editAmountValue: editState?.value ?? '',
    editModalVisible: editState !== undefined,
    entries,
    errorMessage,
    guidanceMessage,
    goToDate,
    hasAnyEntries,
    loadSelectedDate,
    openEditEntry,
    saveEditEntry,
    selectedDate,
    selectedDateKey,
    status,
    summary,
  };
};
