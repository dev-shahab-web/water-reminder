import { useContext, useState, type ReactElement, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  type ScrollViewProps,
  type RefreshControlProps,
  StyleSheet,
  type StyleProp,
  View,
  type ViewStyle,
} from 'react-native';
import { Text } from '@shared/components/themed-text';
import { useTheme } from 'react-native-paper';
import { SafeAreaInsetsContext, SafeAreaView } from 'react-native-safe-area-context';

import { usePageWidth } from '@shared/hooks/use-page-width';
import type { AppTheme } from '@shared/theme';
import { GlassScene } from './glass-surface';

type AppScreenProps = {
  /**
   * Lets the first child paint behind the status bar and up to the sides of the window. It must
   * add the top inset itself.
   */
  bleedTop?: boolean;
  children: ReactNode;
  error?: ReactNode;
  footer?: ReactNode;
  loading?: ReactNode;
  onScroll?: ScrollViewProps['onScroll'];
  refreshControl?: ReactElement<RefreshControlProps>;
  scrollable?: boolean;
  style?: StyleProp<ViewStyle>;
  subtitle?: string;
  title?: string;
};

export function AppScreen({
  bleedTop = false,
  children,
  error,
  footer,
  loading,
  onScroll,
  refreshControl,
  scrollable = false,
  style,
  subtitle,
  title,
}: AppScreenProps) {
  const theme = useTheme<AppTheme>();
  const content = error ?? loading ?? children;
  const insets = useContext(SafeAreaInsetsContext);
  const pageWidth = usePageWidth();
  const [scrolled, setScrolled] = useState(false);
  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (bleedTop) setScrolled(event.nativeEvent.contentOffset.y > 24);
    onScroll?.(event);
  };

  const header =
    title === undefined ? null : (
      <View style={styles.header}>
        <Text
          accessibilityRole="header"
          style={[
            styles.title,
            {
              color: theme.app.colors.textPrimary,
              fontFamily: theme.app.typography.fontFamily.display,
              fontSize: theme.app.typography.fontSize.title,
              lineHeight: theme.app.typography.lineHeight.title,
            },
          ]}
        >
          {title}
        </Text>
        {subtitle === undefined ? null : (
          <Text
            style={[
              styles.subtitle,
              {
                color: theme.app.colors.textSecondary,
                fontSize: theme.app.typography.fontSize.body,
                lineHeight: theme.app.typography.lineHeight.body,
              },
            ]}
          >
            {subtitle}
          </Text>
        )}
      </View>
    );

  return (
    <View
      style={[
        styles.safeArea,
        {
          backgroundColor: theme.app.colors.surfaceBase,
        },
      ]}
    >
      <GlassScene>
        <SafeAreaView edges={bleedTop ? ['bottom'] : undefined} style={styles.safeArea}>
          <KeyboardAvoidingView behavior="padding" enabled={scrollable} style={styles.safeArea}>
            {scrollable ? (
              <ScrollView
                contentContainerStyle={[
                  styles.scrollContent,
                  {
                    padding: theme.app.spacing[6],
                  },
                  style,
                  bleedTop && [styles.page, { maxWidth: pageWidth }],
                ]}
                keyboardDismissMode="on-drag"
                keyboardShouldPersistTaps="handled"
                onScroll={onScroll || bleedTop ? handleScroll : undefined}
                scrollEventThrottle={onScroll || bleedTop ? 64 : undefined}
                refreshControl={refreshControl}
              >
                {header}
                {content}
              </ScrollView>
            ) : (
              <View
                style={[
                  styles.staticContent,
                  {
                    padding: theme.app.spacing[6],
                  },
                  style,
                ]}
              >
                {header}
                {content}
              </View>
            )}
            {footer}
          </KeyboardAvoidingView>
          {bleedTop && scrolled && (
            <View
              pointerEvents="none"
              style={[
                styles.statusBar,
                { backgroundColor: theme.app.colors.surfaceBase, height: insets?.top ?? 0 },
              ]}
            />
          )}
        </SafeAreaView>
      </GlassScene>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: 8,
  },
  page: {
    alignSelf: 'center',
    width: '100%',
  },
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    gap: 24,
  },
  staticContent: {
    flex: 1,
    gap: 24,
  },
  statusBar: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  subtitle: {
    maxWidth: 520,
  },
  title: {
    fontWeight: '700',
  },
});
