import { useMemo } from 'react';
import { useTheme } from 'react-native-paper';

import type { AppTheme } from '@shared/theme';

const premiumColors = ({ colors }: Pick<AppTheme, 'colors'>) => ({
  accent: colors.primary,
  background: colors.background,
  border: colors.outline,
  muted: colors.onSurfaceVariant,
  onAccent: colors.onPrimary,
  raised: colors.surfaceVariant,
  selected: colors.primaryContainer,
  surface: colors.surface,
  text: colors.onSurface,
});

export type PremiumColors = ReturnType<typeof premiumColors>;

/** Plus surfaces follow whichever palette the rest of the app is wearing. */
export function usePremiumStyle<T>(createStyles: (colors: PremiumColors) => T) {
  const theme = useTheme<AppTheme>();
  return useMemo(() => {
    const colors = premiumColors(theme);
    return { colors, styles: createStyles(colors) };
  }, [createStyles, theme]);
}
