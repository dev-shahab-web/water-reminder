import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type AlertButton,
  type ViewProps,
} from 'react-native';
import { useTheme } from 'react-native-paper';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@shared/components/primary-button';
import { SecondaryButton } from '@shared/components/secondary-button';
import { Text } from '@shared/components/themed-text';
import {
  answerDialog,
  dismissDialog,
  getDialog,
  registerDialogHost,
  subscribeToDialogs,
  type DialogRequest,
} from '@shared/dialog/dialog-service';
import { useAppReduceMotion } from '@shared/motion/motion-provider';
import type { AppTheme } from '@shared/theme';

import { StillGaze } from './mochi-motion';
import { MochiOtter } from './mochi-otter';
import type { MochiPose } from './mochi-rig';
import { MochiShore, RiverBackdrop } from './mochi-river';

type MochiSheetProps = {
  /** Stays below the scrolling content, always within reach. */
  actions?: ReactNode;
  children?: ReactNode;
  closeLabel?: string;
  /** Off when an accidental outside tap would lose typed text. */
  dismissOnOutsideTap?: boolean;
  onClose: () => void;
  placement?: 'bottom' | 'center';
  pose?: MochiPose;
  subtitle?: string;
  title?: string;
  visible: boolean;
};

export function MochiSheet({
  actions,
  children,
  closeLabel = 'Close',
  dismissOnOutsideTap = true,
  onClose,
  placement = 'bottom',
  pose = 'hello',
  subtitle,
  title,
  visible,
}: MochiSheetProps) {
  const theme = useTheme<AppTheme>();
  const reduceMotion = useAppReduceMotion();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const bottom = placement === 'bottom';
  const otter = height < 640 ? 92 : 124;
  // On a sideways phone the words and buttons need all the room.
  const short = height < 520;

  return (
    <Modal
      animationType="fade"
      navigationBarTranslucent
      onRequestClose={onClose}
      statusBarTranslucent
      transparent
      visible={visible}
    >
      <StillGaze>
        <View accessibilityViewIsModal style={styles.root}>
          <Pressable
            accessibilityElementsHidden={!dismissOnOutsideTap}
            accessibilityLabel={closeLabel}
            accessibilityRole="button"
            disabled={!dismissOnOutsideTap}
            importantForAccessibility={dismissOnOutsideTap ? 'yes' : 'no'}
            onPress={onClose}
            style={[StyleSheet.absoluteFill, styles.scrim]}
          />
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            pointerEvents="box-none"
            style={[
              styles.avoid,
              { paddingTop: insets.top + 16 },
              bottom
                ? styles.bottom
                : { justifyContent: 'center', padding: 20, paddingBottom: insets.bottom + 16 },
            ]}
          >
            <Entrance
              bottom={bottom}
              style={[
                styles.card,
                bottom ? styles.bottomCard : styles.centerCard,
                {
                  backgroundColor: theme.colors.background,
                  borderColor: theme.colors.outline,
                },
              ]}
            >
              {!short && (
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={[styles.header, { height: otter + 24 }]}
                >
                  <RiverBackdrop />
                  <MochiOtter motion={!reduceMotion} pose={pose} size={otter} />
                  <MochiShore small />
                </View>
              )}
              <ScrollView
                bounces={false}
                contentContainerStyle={[styles.content, short && styles.shortContent]}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                style={styles.scroll}
              >
                {title === undefined ? null : (
                  <Text
                    accessibilityRole="header"
                    style={[
                      styles.title,
                      {
                        color: theme.colors.onSurface,
                        fontFamily: theme.app.typography.fontFamily.display,
                      },
                    ]}
                  >
                    {title}
                  </Text>
                )}
                {subtitle === undefined ? null : (
                  <Text style={[styles.subtitle, { color: theme.colors.onSurfaceVariant }]}>
                    {subtitle}
                  </Text>
                )}
                {children}
              </ScrollView>
              {actions === undefined ? null : <View style={styles.actions}>{actions}</View>}
              <View style={{ height: bottom ? insets.bottom + 16 : 20 }} />
            </Entrance>
          </KeyboardAvoidingView>
        </View>
      </StillGaze>
    </Modal>
  );
}

// A layout animation would pin the sheet to where Android first measured the window,
// before it grew behind the navigation bar. A transform follows the final layout.
function Entrance({ bottom, ...props }: ViewProps & { bottom: boolean }) {
  const reduceMotion = useAppReduceMotion();
  const progress = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    progress.value = withTiming(1, {
      duration: reduceMotion ? 0 : bottom ? 300 : 200,
      easing: Easing.out(Easing.cubic),
    });
  }, [bottom, progress, reduceMotion]);
  const { style, ...rest } = props;
  const entrance = useAnimatedStyle(() => ({
    transform: bottom
      ? [{ translateY: (1 - progress.value) * 420 }]
      : [{ scale: 0.92 + 0.08 * progress.value }],
  }));
  return <Animated.View style={[style, entrance]} {...rest} />;
}

/** Shows requests from showDialog. Mount once, at the app root. */
export function MochiDialogHost() {
  const request = useSyncExternalStore(subscribeToDialogs, getDialog, getDialog);
  useEffect(() => registerDialogHost(), []);
  return request ? <MochiDialog key={request.id} request={request} /> : null;
}

function MochiDialog({ request }: { request: DialogRequest }) {
  const theme = useTheme<AppTheme>();
  const { fontScale } = useWindowDimensions();
  const { buttons } = request;
  const destructive = buttons.some((button) => button.style === 'destructive');
  const sideBySide =
    buttons.length === 2 &&
    fontScale <= 1.2 &&
    buttons.every((button) => (button.text ?? '').length <= 13);
  // Side by side keeps Android's order. Stacked puts the main choice on top.
  const isCancel = (button: AlertButton) => button.style === 'cancel';
  const ordered = [...buttons].sort((a, b) =>
    sideBySide
      ? Number(isCancel(b)) - Number(isCancel(a))
      : Number(isCancel(a)) - Number(isCancel(b)),
  );

  return (
    <MochiSheet
      actions={
        <View style={sideBySide ? styles.row : styles.stack}>
          {ordered.map((button, index) => {
            const Button = isCancel(button) && buttons.length > 1 ? SecondaryButton : PrimaryButton;
            return (
              <View key={`${index}-${button.text}`} style={sideBySide ? styles.half : undefined}>
                <Button
                  label={button.text ?? 'OK'}
                  onPress={() => answerDialog(request.id, button)}
                  style={[
                    styles.pill,
                    button.style === 'destructive' && { backgroundColor: theme.colors.error },
                  ]}
                />
              </View>
            );
          })}
        </View>
      }
      closeLabel="Dismiss"
      onClose={() => dismissDialog(request)}
      placement="center"
      pose={destructive ? 'comfort' : 'hello'}
      subtitle={request.message}
      title={request.title}
      visible
    />
  );
}

const styles = StyleSheet.create({
  actions: { paddingHorizontal: 20, paddingTop: 4 },
  avoid: { alignItems: 'center', flex: 1 },
  bottom: { justifyContent: 'flex-end' },
  bottomCard: {
    borderBottomWidth: 0,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    maxWidth: 560,
  },
  card: { borderWidth: 1, flexShrink: 1, overflow: 'hidden', width: '100%' },
  centerCard: { borderRadius: 32, maxWidth: 420 },
  content: { gap: 12, paddingBottom: 16, paddingHorizontal: 20, paddingTop: 6 },
  half: { flex: 1 },
  header: { alignItems: 'center', flexShrink: 0, justifyContent: 'flex-end', paddingBottom: 20 },
  pill: { borderRadius: 28, minHeight: 54 },
  root: { flex: 1 },
  row: { flexDirection: 'row', gap: 10 },
  scrim: { backgroundColor: 'rgba(30, 24, 14, 0.52)' },
  scroll: { flexGrow: 0, flexShrink: 1 },
  shortContent: { paddingTop: 20 },
  stack: { gap: 10 },
  subtitle: { fontSize: 16, lineHeight: 23, textAlign: 'center' },
  title: {
    fontSize: 23,
    fontWeight: '900',
    letterSpacing: -0.4,
    lineHeight: 29,
    textAlign: 'center',
  },
});
