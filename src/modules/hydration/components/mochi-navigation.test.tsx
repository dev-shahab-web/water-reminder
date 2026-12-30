import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { MochiNavigation } from './mochi-navigation';

jest.mock('expo-router', () => ({
  router: { navigate: jest.fn() },
}));
jest.mock('@platform/telemetry', () => ({ trackEventSafely: jest.fn() }));
jest.mock('@shared/components/material-community-icon', () => ({
  PaperMaterialCommunityIcon: () => null,
}));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('tab navigation', () => {
  it.each([
    ['Open hydration history', '/history'],
    ['Open hydration statistics', '/statistics'],
  ])('switches to the tab that is already open: %s', (label, path) => {
    render(<MochiNavigation active="Today" />);
    fireEvent.press(screen.getByLabelText(label));
    expect(router.navigate).toHaveBeenCalledWith(path);
  });

  it('returns to Today', () => {
    render(<MochiNavigation active="Insights" />);
    fireEvent.press(screen.getByLabelText('Today'));
    expect(router.navigate).toHaveBeenCalledWith('/');
  });

  it('stays where it is when the open tab is pressed again', () => {
    render(<MochiNavigation active="History" />);
    fireEvent.press(screen.getByLabelText('Open hydration history'));
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
