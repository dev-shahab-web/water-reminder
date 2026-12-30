import { Alert, Platform, type AlertButton, type AlertOptions } from 'react-native';

export type DialogRequest = {
  buttons: readonly AlertButton[];
  id: number;
  message?: string;
  options?: AlertOptions;
  title: string;
};

let queue: readonly DialogRequest[] = [];
let hosts = 0;
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export const getDialog = () => queue[0];
export const subscribeToDialogs = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Called by the on-screen host. Until one is mounted, requests use the system dialog. */
export const registerDialogHost = () => {
  hosts += 1;
  return () => {
    hosts -= 1;
  };
};

/**
 * Drop-in replacement for Alert.alert that shows Mochi's dialog.
 * iOS cannot stack a second modal from the app root, so it keeps the system alert.
 */
export const showDialog = (
  title: string,
  message?: string,
  buttons?: AlertButton[],
  options?: AlertOptions,
) => {
  if (Platform.OS !== 'android' || hosts === 0) {
    Alert.alert(title, message, buttons, options);
    return;
  }
  queue = [
    ...queue,
    {
      buttons: buttons?.length ? buttons : [{ text: 'OK' }],
      id: nextId++,
      message,
      options,
      title,
    },
  ];
  emit();
};

/** Closes the dialog once, then runs the chosen action. A second tap is ignored. */
export const answerDialog = (id: number, button?: AlertButton) => {
  const request = queue[0];
  if (request?.id !== id) return;
  queue = queue.slice(1);
  emit();
  if (button) button.onPress?.();
  else request.options?.onDismiss?.();
};

/** Back and outside taps act as the cancel button; a lone button is acknowledged. */
export const dismissDialog = (request: DialogRequest) => {
  const cancel =
    request.buttons.find((button) => button.style === 'cancel') ??
    (request.buttons.length === 1 ? request.buttons[0] : undefined);
  if (cancel || request.options?.cancelable) answerDialog(request.id, cancel);
};
