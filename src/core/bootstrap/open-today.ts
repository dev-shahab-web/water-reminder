import { router } from 'expo-router';

/**
 * Shows the Today that is already open, never a second one on top. Pages above the tabs
 * are closed first; only `navigate` also switches the tab and passes the params on.
 */
export const openToday = (params: Record<string, string>): void => {
  if (router.canDismiss()) router.dismissAll();
  router.navigate({ pathname: '/', params });
};
