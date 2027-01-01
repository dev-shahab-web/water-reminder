import { StyleSheet, type PressableProps, type TextProps } from 'react-native';
import { Text } from '@shared/components/themed-text';
import { Icon, useTheme } from 'react-native-paper';

import { AnimatedPressableScale } from '@shared/motion';
import type { AppTheme } from '@shared/theme';

type SecondaryButtonProps = PressableProps & {
  icon?: string;
  label: string;
  labelMaxFontSizeMultiplier?: TextProps['maxFontSizeMultiplier'];
  labelNumberOfLines?: TextProps['numberOfLines'];
};

export function SecondaryButton({
  disabled = false,
  icon,
  label,
  labelMaxFontSizeMultiplier,
  labelNumberOfLines,
  style,
  ...props
}: SecondaryButtonProps) {
  const theme = useTheme<AppTheme>();
  const contentColor = theme.app.colors.textPrimary;

  return (
    <AnimatedPressableScale
      glass="inset"
      accessibilityRole="button"
      disabled={disabled}
      pressedScale={0.982}
      style={(state) => [
        styles.button,
        {
          borderRadius: theme.app.radius.md,
          opacity: state.pressed && !disabled ? 0.72 : disabled ? 0.5 : 1,
        },
        typeof style === 'function' ? style(state) : style,
      ]}
      {...props}
    >
      {icon === undefined ? null : <Icon color={contentColor} size={20} source={icon} />}
      <Text
        maxFontSizeMultiplier={labelMaxFontSizeMultiplier}
        numberOfLines={labelNumberOfLines}
        style={[
          styles.label,
          {
            color: contentColor,
            fontSize: theme.app.typography.fontSize.body,
            lineHeight: theme.app.typography.lineHeight.body,
          },
        ]}
      >
        {/* Android can measure a label a hair too narrow and hide its last word. The space adds room. */}
        {`${label} `}
      </Text>
    </AnimatedPressableScale>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    minHeight: 52,
    minWidth: 0,
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  label: {
    flexShrink: 1,
    fontWeight: '700',
    minWidth: 0,
    textAlign: 'center',
  },
});
