import '@testing-library/react-native';
import { jest } from '@jest/globals';

jest.mock('@react-native-firebase/analytics', () => {
  const analytics = () => ({
    logEvent: jest.fn(async () => undefined),
    logScreenView: jest.fn(async () => undefined),
    setAnalyticsCollectionEnabled: jest.fn(async () => undefined),
  });

  return analytics;
});

jest.mock('@react-native-firebase/crashlytics', () => {
  const crashlytics = () => ({
    recordError: jest.fn(),
    setAttribute: jest.fn(async () => undefined),
    setAttributes: jest.fn(async () => undefined),
    setCrashlyticsCollectionEnabled: jest.fn(async () => undefined),
  });

  return crashlytics;
});

// The native graphics engine is not available here, so canvases stay empty.
jest.mock('@shopify/react-native-skia', () => {
  const anything = (): unknown =>
    new Proxy(() => undefined, {
      apply: () => anything(),
      get: (_, name) =>
        name === Symbol.iterator || name === 'then' || name === Symbol.toPrimitive
          ? undefined
          : anything(),
    });
  return {
    Canvas: () => null,
    Picture: () => null,
    Skia: anything(),
    TileMode: { Clamp: 0 },
    loadData: async () => null,
  };
});
