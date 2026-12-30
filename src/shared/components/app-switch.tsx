import { Switch, type SwitchProps } from 'react-native';
import { useTheme } from 'react-native-paper';

import type { AppTheme } from '@shared/theme';

/** Android colors a bare Switch from the system accent, so it needs the app palette. */
export function AppSwitch({ value, ...props }: SwitchProps) {
  const { colors, dark } = useTheme<AppTheme>();
  return (
    <Switch
      ios_backgroundColor={colors.surfaceVariant}
      thumbColor={value ? colors.onPrimary : dark ? colors.onSurface : colors.surface}
      trackColor={{ false: `${colors.onSurfaceVariant}80`, true: colors.primary }}
      value={value}
      {...props}
    />
  );
}
