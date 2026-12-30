import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert, Platform } from 'react-native';

import {
  answerDialog,
  dismissDialog,
  getDialog,
  registerDialogHost,
  showDialog,
} from './dialog-service';

const platform = Platform.OS;
let alert: ReturnType<typeof jest.spyOn>;
let unregister: (() => void) | undefined;

beforeEach(() => {
  Platform.OS = 'android';
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  unregister = registerDialogHost();
});

afterEach(() => {
  for (let open = getDialog(); open; open = getDialog()) answerDialog(open.id);
  unregister?.();
  Platform.OS = platform;
  alert.mockRestore();
});

describe('dialog service', () => {
  it('runs a destructive action once even when it is tapped twice', () => {
    const remove = jest.fn();
    const button = { text: 'Delete', style: 'destructive' as const, onPress: remove };
    showDialog('Delete this entry?', '250 ml', [{ text: 'Keep it', style: 'cancel' }, button]);
    const { id } = getDialog();
    answerDialog(id, button);
    answerDialog(id, button);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(getDialog()).toBeUndefined();
    expect(alert).not.toHaveBeenCalled();
  });

  it('treats back and outside taps as cancel, never as the destructive action', () => {
    const remove = jest.fn();
    const keep = jest.fn();
    showDialog('Delete?', undefined, [
      { text: 'Keep it', style: 'cancel', onPress: keep },
      { text: 'Delete', style: 'destructive', onPress: remove },
    ]);
    dismissDialog(getDialog());
    expect(keep).toHaveBeenCalledTimes(1);
    expect(remove).not.toHaveBeenCalled();
  });

  it('waits for an answer when there is no cancel choice', () => {
    showDialog('Choose', undefined, [{ text: 'A' }, { text: 'B' }]);
    dismissDialog(getDialog());
    expect(getDialog().title).toBe('Choose');
  });

  it('shows a dialog raised by another one after it closes', () => {
    showDialog('Import?', undefined, [
      { text: 'Import', onPress: () => showDialog('Import failed') },
    ]);
    const first = getDialog();
    answerDialog(first.id, first.buttons[0]);
    expect(getDialog().title).toBe('Import failed');
    expect(getDialog().buttons).toEqual([{ text: 'OK' }]);
  });

  it('falls back to the system alert before the app shell is ready', () => {
    unregister?.();
    unregister = undefined;
    showDialog('Reminder action failed', 'Please try again.');
    expect(alert).toHaveBeenCalledWith(
      'Reminder action failed',
      'Please try again.',
      undefined,
      undefined,
    );
    expect(getDialog()).toBeUndefined();
  });
});
