import { Keyboard, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@shared/components/themed-text';
import { useTheme } from 'react-native-paper';

import { PrimaryButton, SecondaryButton } from '@shared/components';
import type { AppTheme } from '@shared/theme';
import { MochiSheet } from './mochi-sheet';

type AmountEntryModalProps = {
  errorMessage?: string;
  guidanceMessage?: string;
  onCancel: () => void;
  onChangeAmount: (amount: string) => void;
  onSave: () => void;
  saveLabel: string;
  title: string;
  unitLabel: string;
  value: string;
  visible: boolean;
};

export function AmountEntryModal({
  errorMessage,
  guidanceMessage,
  onCancel,
  onChangeAmount,
  onSave,
  saveLabel,
  title,
  unitLabel,
  value,
  visible,
}: AmountEntryModalProps) {
  const theme = useTheme<AppTheme>();

  return (
    <MochiSheet
      actions={
        <View style={styles.actions}>
          <PrimaryButton icon="check" label={saveLabel} onPress={onSave} style={styles.pill} />
          <SecondaryButton
            label="Cancel"
            onPress={() => {
              Keyboard.dismiss();
              onCancel();
            }}
            style={styles.pill}
          />
        </View>
      }
      closeLabel="Close amount entry"
      onClose={onCancel}
      pose="sip"
      subtitle={`Enter the amount in ${unitLabel}.`}
      title={title}
      visible={visible}
    >
      <TextInput
        accessibilityLabel={`Water amount in ${unitLabel}`}
        keyboardType="number-pad"
        onChangeText={onChangeAmount}
        onSubmitEditing={onSave}
        placeholder="250"
        placeholderTextColor={theme.app.colors.textSecondary}
        returnKeyType="done"
        selectTextOnFocus
        style={[
          styles.input,
          {
            backgroundColor: theme.colors.surface,
            borderColor:
              errorMessage === undefined
                ? theme.app.colors.borderSubtle
                : theme.app.colors.statusError,
            borderRadius: theme.app.radius.md,
            color: theme.app.colors.textPrimary,
            fontSize: theme.app.typography.fontSize.title,
            lineHeight: theme.app.typography.lineHeight.title,
          },
        ]}
        value={value}
      />
      {errorMessage === undefined ? null : (
        <Text
          accessibilityRole="alert"
          style={[
            styles.supportingText,
            {
              color: theme.app.colors.statusError,
              fontSize: theme.app.typography.fontSize.caption,
              lineHeight: theme.app.typography.lineHeight.caption,
            },
          ]}
        >
          {errorMessage}
        </Text>
      )}
      {guidanceMessage === undefined ? null : (
        <Text
          style={[
            styles.supportingText,
            {
              color: theme.app.colors.textSecondary,
              fontSize: theme.app.typography.fontSize.caption,
              lineHeight: theme.app.typography.lineHeight.caption,
            },
          ]}
        >
          {guidanceMessage}
        </Text>
      )}
    </MochiSheet>
  );
}

const styles = StyleSheet.create({
  actions: { gap: 10 },
  input: {
    borderWidth: 1.5,
    fontWeight: '900',
    minHeight: 64,
    paddingHorizontal: 16,
    paddingVertical: 12,
    textAlign: 'center',
  },
  pill: { borderRadius: 28, minHeight: 54 },
  supportingText: { textAlign: 'center' },
});
