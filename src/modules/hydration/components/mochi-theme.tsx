import type { AppTheme } from '@shared/theme';

export function mochiTheme(base: AppTheme): AppTheme {
  // Keep user-selected Plus palettes, fonts and icon styles intact.
  if (base.app.presentation.id !== 'default') return base;
  const dark = base.dark;
  const paper = dark ? '#202c25' : '#fff4df';
  const card = dark ? '#2c3c32' : '#fffaf0';
  const ink = dark ? '#fff0cd' : '#233f2d';
  const muted = dark ? '#dfcfae' : '#685640';
  const border = dark ? '#52634f' : '#e5ccaa';
  const accent = dark ? '#c1dc9a' : '#315c3a';
  const pale = dark ? '#40583f' : '#e2ebc9';
  const onAccent = dark ? '#1f3322' : '#fffaf0';
  const error = dark ? '#f2a78f' : '#a8402a';
  const inset = dark ? '#374939' : '#f8e8cc';
  return {
    ...base,
    colors: {
      ...base.colors,
      background: paper,
      surface: card,
      onSurface: ink,
      onBackground: ink,
      onSurfaceVariant: muted,
      surfaceVariant: inset,
      outline: border,
      primary: accent,
      onPrimary: onAccent,
      error,
      primaryContainer: pale,
      onPrimaryContainer: ink,
      secondary: muted,
      secondaryContainer: inset,
      onSecondaryContainer: ink,
      elevation: { ...base.colors.elevation, level1: card, level2: card, level3: inset },
    },
    app: {
      ...base.app,
      presentation: { ...base.app.presentation, surfaceStyle: 'tonal' },
      radius: { ...base.app.radius, md: 22, lg: 26 },
      colors: {
        ...base.app.colors,
        actionPrimary: accent,
        actionSecondary: muted,
        hydrationProgress: dark ? '#a6d6ee' : '#416987',
        hydrationComplete: accent,
        statusError: error,
        surfaceBase: paper,
        surfaceSubtle: inset,
        borderSubtle: border,
        textPrimary: ink,
        textSecondary: muted,
      },
    },
  };
}
