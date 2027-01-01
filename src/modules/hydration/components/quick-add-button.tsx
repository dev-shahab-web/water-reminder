import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@shared/components/themed-text';
import { useTheme } from 'react-native-paper';

import type { MeasurementUnit } from '@modules/settings';
import {
  getMeasurementUnitLabel,
  getMeasurementValue,
} from '@modules/settings/utils/settings-options';
import { EnamelMug, MaterialCommunityIcon } from '@shared/components';
import { usePageWidth } from '@shared/hooks/use-page-width';
import { getMugShape, getMugWidth } from '@shared/components/mug-shape';
import { AnimatedPressableScale } from '@shared/motion';
import type { AppTheme } from '@shared/theme';
import { alternateGlassCapacity } from '../utils/glass-options';

export type QuickAddCardVariant = { amountMl: number; type: 'preset' } | { type: 'add' };

type QuickAddButtonProps = {
  disabled?: boolean;
  measurementUnit: MeasurementUnit;
  onPress: () => void;
  variant: QuickAddCardVariant;
};

export const QuickAddButton = memo(function QuickAddButton({
  disabled = false,
  measurementUnit,
  onPress,
  variant,
}: QuickAddButtonProps) {
  const pageWidth = usePageWidth();
  const theme = useTheme<AppTheme>();
  const isAddCard = variant.type === 'add';
  const amountLabel =
    variant.type === 'preset' ? getMeasurementValue(variant.amountMl, measurementUnit) : undefined;
  const unitLabel = getMeasurementUnitLabel(measurementUnit);

  return (
    <AnimatedPressableScale
      glass="regular"
      accessibilityLabel={
        variant.type === 'preset'
          ? `Add ${amountLabel} ${unitLabel} of water`
          : 'Choose glass sizes'
      }
      accessibilityRole="button"
      disabled={disabled}
      onLongPress={isAddCard ? onPress : undefined}
      onPress={onPress}
      pressedScale={0.975}
      style={({ pressed }) => [
        styles.button,
        {
          minWidth: Math.max(90, (pageWidth - 56) / 3),
          borderRadius: theme.app.radius.md,
          borderBottomWidth: 3,
          borderColor: theme.app.colors.borderSubtle,

          opacity: disabled ? 0.48 : pressed ? 0.76 : 1,
        },
      ]}
    >
      <View style={styles.content}>
        {variant.type === 'preset' ? (
          <View style={styles.mug}>
            <EnamelMug
              amountMl={variant.amountMl}
              size={getMugWidth(getMugShape(variant.amountMl)) * 0.62}
            />
          </View>
        ) : (
          <MaterialCommunityIcon color={theme.app.colors.hydrationProgress} name="plus" size={26} />
        )}
        {variant.type === 'preset' ? (
          <>
            <Text
              style={[
                styles.amount,
                {
                  color: theme.app.colors.textPrimary,
                  fontSize: 16,
                  lineHeight: theme.app.typography.lineHeight.subtitle,
                },
              ]}
            >
              +{amountLabel} {unitLabel}
            </Text>
            <Text
              style={{
                color: theme.app.colors.textSecondary,
                fontSize: theme.app.typography.fontSize.caption,
              }}
            >
              ≈ {alternateGlassCapacity(variant.amountMl, measurementUnit)}
            </Text>
          </>
        ) : (
          <Text
            style={[
              styles.addLabel,
              {
                color: theme.app.colors.textSecondary,
                fontSize: theme.app.typography.fontSize.body,
                lineHeight: theme.app.typography.lineHeight.body,
              },
            ]}
          >
            Glasses
          </Text>
        )}
      </View>
    </AnimatedPressableScale>
  );
});

const styles = StyleSheet.create({
  mug: { height: 58, justifyContent: 'flex-end' },
  amount: {
    fontWeight: '800',
  },
  addLabel: {
    fontWeight: '800',
  },
  button: {
    alignItems: 'center',
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 122,
    flexShrink: 0,
    paddingHorizontal: 7,
    paddingVertical: 9,
  },
  content: {
    alignItems: 'center',
    gap: 2,
  },
});
