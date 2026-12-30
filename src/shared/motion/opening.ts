import { useSyncExternalStore } from 'react';

// While the opening covers the screen, everything behind it waits with its own motion.
let covering = false;
const listeners = new Set<() => void>();

export const setOpeningCovers = (next: boolean) => {
  if (covering === next) return;
  covering = next;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const isCovering = () => covering;

export const useOpeningCovers = () => useSyncExternalStore(subscribe, isCovering, isCovering);
