import { describe, expect, it, jest } from '@jest/globals';
import { renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { usePageWidth } from './use-page-width';

let mockWidth = 0;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ fontScale: 1, height: 400, scale: 2, width: mockWidth }),
}));

const pageWidth = async (width: number, left = 0) => {
  mockWidth = width;
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SafeAreaInsetsContext.Provider value={{ bottom: 0, left, right: 0, top: 0 }}>
      {children}
    </SafeAreaInsetsContext.Provider>
  );
  return (await renderHook(() => usePageWidth(), { wrapper })).result.current;
};

describe('the width of a page', () => {
  it('fills a phone and stays readable on a tablet', async () => {
    expect(await pageWidth(411)).toBe(411);
    expect(await pageWidth(1280)).toBe(640);
  });

  it('stays centered and clear of a camera at one side', async () => {
    expect(await pageWidth(600, 40)).toBe(520);
  });
});
