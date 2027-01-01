import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppScreen } from '@shared/components/app-screen';
import { IconButton } from '@shared/components/icon-button';
import { Text } from '@shared/components/themed-text';
import type { AppTheme } from '@shared/theme';

import { FollowTouch } from './mochi-motion';
import { MochiOtter } from './mochi-otter';
import { getCueMs, replyTo, type MochiCue, type MochiGesture, type MochiPose } from './mochi-rig';
import {
  BubblePlace,
  MochiBubble,
  MochiMotion,
  MochiPlace,
  MochiShore,
  MochiTouchable,
  RiverBackdrop,
  RiverTouch,
  RiverWide,
  useMochiSize,
  useRiverReach,
  useHeroVisibility,
  useMotion,
} from './mochi-river';
import { useSky } from './mochi-sky';
import { useMochiStage } from './mochi-stage';

type MochiHeroProps = {
  /** Horizontal screen padding the river should run across. */
  bleed?: number;
  /** Extra controls between the title and Mochi. */
  children?: ReactNode;
  message: string;
  /** Follows the screen it is on unless given. */
  motion?: boolean;
  onBack?: () => void;
  onLayout?: (event: LayoutChangeEvent) => void;
  pose?: MochiPose;
  size?: 'regular' | 'compact';
  title?: string;
};

export function MochiHero({
  bleed = 16,
  children,
  message,
  motion: given,
  onBack,
  onLayout,
  pose = 'hello',
  size = 'compact',
  title,
}: MochiHeroProps) {
  const { colors, app } = useTheme<AppTheme>();
  const screen = useMotion();
  const motion = given ?? screen.motion;
  const reach = useRiverReach();
  const insets = useSafeAreaInsets();
  const otter = useMochiSize(size === 'regular' ? 0.46 : 0.37);
  const [touch, setTouch] = useState<{ count: number; cue: MochiCue; message: string }>();
  const [span, setSpan] = useState(0);
  const travel = Math.max(0, span - otter - 16);
  const stage = useMochiStage(travel, otter);
  const sky = useSky(motion);

  useEffect(() => {
    if (!touch) return;
    const timer = setTimeout(() => setTouch(undefined), getCueMs(touch.cue) + 900);
    return () => clearTimeout(timer);
  }, [touch]);

  const onGesture = (action: MochiGesture) =>
    setTouch((current) => {
      const count = (current?.count ?? -1) + 1;
      return { count, cue: { action, id: `touch-${Date.now()}` }, message: replyTo(action, count) };
    });
  const onRiver = (x: number) => {
    if (touch) return;
    const to = x - reach > span / 2 ? 1 : 0;
    const walks = pose !== 'rest' && to !== stage.side;
    setTouch({
      count: 0,
      cue: { action: walks ? 'walk' : 'peer', id: `river-${Date.now()}`, to },
      message: 'Ooh, ripples!',
    });
  };
  const currentPose = touch && pose !== 'rest' && touch.cue.action !== 'walk' ? 'joy' : pose;
  const currentMessage = touch?.message ?? message;

  return (
    <View
      onLayout={onLayout}
      style={{
        backgroundColor: colors.background,
        marginHorizontal: -bleed,
        paddingTop: insets.top,
      }}
    >
      <RiverWide>
        <RiverBackdrop motion={motion} ripple={stage.ripple} sky={sky} statusBar={insets.top} />
        <RiverTouch onTouch={onRiver} ripple={stage.ripple} />
      </RiverWide>
      {title !== undefined && (
        <View style={styles.titleRow}>
          {onBack && (
            <IconButton
              accessibilityLabel="Go back"
              icon="back"
              onPress={onBack}
              style={styles.round}
            />
          )}
          <View style={[styles.titlePlate, { backgroundColor: colors.background }]}>
            <Text
              accessibilityRole="header"
              style={[
                styles.title,
                { color: colors.onSurface, fontFamily: app.typography.fontFamily.display },
              ]}
            >
              {title}
            </Text>
          </View>
        </View>
      )}
      {children}
      <View
        onLayout={({ nativeEvent }) => setSpan(nativeEvent.layout.width)}
        pointerEvents="box-none"
        style={[styles.scene, { minHeight: otter + 26 }]}
      >
        <MochiPlace size={otter} stage={stage} travel={travel}>
          <MochiTouchable
            label={`Mochi. ${currentMessage}`}
            onGesture={onGesture}
            pose={currentPose}
            size={otter}
          >
            <MochiOtter
              cue={touch?.cue}
              motion={motion}
              pose={currentPose}
              size={otter}
              sky={sky}
              stage={stage}
            />
          </MochiTouchable>
        </MochiPlace>
        <BubblePlace shift={otter + 4} stage={stage} style={styles.bubble}>
          <MochiBubble
            fontSize={size === 'regular' ? 18 : 16}
            message={currentMessage}
            motion={motion}
            right={stage.side === 1}
          />
        </BubblePlace>
      </View>
      <RiverWide front>
        <MochiShore sky={sky} />
      </RiverWide>
    </View>
  );
}

type MochiScreenProps = Pick<MochiHeroProps, 'message' | 'onBack' | 'pose' | 'size' | 'title'> &
  Pick<ComponentProps<typeof AppScreen>, 'children' | 'footer' | 'refreshControl' | 'style'> & {
    heroContent?: ReactNode;
    /** Holds Mochi still, for example behind an open sheet. */
    paused?: boolean;
  };

/** Lets Mochi follow a finger anywhere on the screen. */
export function ScreenTouch({ children }: { children: ReactNode }) {
  return <FollowTouch enabled={useMotion().motion}>{children}</FollowTouch>;
}

/** A scrolling screen that opens on Mochi's river. */
export function MochiScreen({
  children,
  footer,
  heroContent,
  message,
  onBack,
  paused = false,
  pose,
  refreshControl,
  size,
  style,
  title,
}: MochiScreenProps) {
  const hero = useHeroVisibility();
  return (
    <MochiMotion visible={hero.visible && !paused}>
      <ScreenTouch>
        <AppScreen
          bleedTop
          footer={footer}
          onScroll={hero.onScroll}
          refreshControl={refreshControl}
          scrollable
          style={[styles.screen, style]}
        >
          <MochiHero
            message={message}
            onBack={onBack}
            onLayout={hero.onLayout}
            pose={pose}
            size={size}
            title={title}
          >
            {heroContent}
          </MochiHero>
          {children}
        </AppScreen>
      </ScreenTouch>
    </MochiMotion>
  );
}

const styles = StyleSheet.create({
  bubble: { flex: 1, alignSelf: 'center', marginLeft: 2, marginRight: 16, marginBottom: 34 },
  round: { borderRadius: 26 },
  scene: { flexDirection: 'row', alignItems: 'center', paddingBottom: 27, paddingLeft: 8 },
  screen: { gap: 20, paddingHorizontal: 16, paddingTop: 0 },
  title: { fontWeight: '900', fontSize: 24, letterSpacing: -0.6 },
  titlePlate: { borderRadius: 24, flexShrink: 1, paddingHorizontal: 16, paddingVertical: 6 },
  titleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    paddingBottom: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
});
