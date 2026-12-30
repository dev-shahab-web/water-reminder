import { describe, expect, it } from '@jest/globals';
import { act } from '@testing-library/react-native';
import { router, Stack, Tabs } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import { openToday } from './open-today';

const page = (name: string) =>
  function Page() {
    return <Text>{name}</Text>;
  };
const open = (initialUrl: string) =>
  renderRouter(
    {
      '(tabs)/_layout': () => <Tabs backBehavior="initialRoute" />,
      '(tabs)/history': page('History'),
      '(tabs)/index': page('Today'),
      _layout: () => <Stack />,
      settings: page('Settings'),
    },
    { initialUrl },
  );

describe('opening Today from a reminder', () => {
  it('leaves another tab', () => {
    const view = open('/');
    act(() => router.navigate('/history'));
    expect(view.getPathname()).toBe('/history');
    act(() => openToday({ reminderPulse: '1' }));
    expect(view.getPathname()).toBe('/');
    expect(view.getSearchParams()).toEqual({ reminderPulse: '1' });
  });

  it('closes the pages on top, whichever tab is below', () => {
    (['/', '/history'] as const).forEach((tab) => {
      const view = open('/');
      act(() => router.navigate(tab));
      act(() => router.push('/settings' as never));
      expect(view.getPathname()).toBe('/settings');
      act(() => openToday({ reminderPulse: '2' }));
      expect(view.getPathname()).toBe('/');
      expect(router.canGoBack()).toBe(false);
      view.unmount();
    });
  });

  it('stays on Today and passes on the new reminder', () => {
    const view = open('/');
    act(() => openToday({ reminderPulse: '3' }));
    expect(view.getPathname()).toBe('/');
    expect(view.getSearchParams()).toEqual({ reminderPulse: '3' });
  });
});
