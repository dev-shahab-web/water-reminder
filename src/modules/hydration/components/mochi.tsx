import { MochiOtter } from './mochi-otter';
import {
  firstSipMs,
  getCueMs,
  getDrinkMs,
  mugLines,
  replyTo,
  type MochiCue,
  type MochiFinale,
  type MochiGesture,
  type MochiPose,
} from './mochi-rig';
import {
  BubblePlace,
  MochiBubble,
  MochiPlace,
  MochiShore,
  MochiTouchable,
  RiverBackdrop,
  RiverTouch,
  RiverWide,
  useMochiSize,
  useRiverReach,
  useMotion,
} from './mochi-river';
import { useSky } from './mochi-sky';
import { useMochiStage } from './mochi-stage';
import { getMugShape } from '@shared/components/mug-shape';
import { IconButton } from '@shared/components/icon-button';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';
import { useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getStorage } from '@platform/storage';
import { Text } from '@shared/components/themed-text';
import type { AppTheme } from '@shared/theme';
import type { MeasurementUnit } from '@modules/settings';
import {
  formatMeasurementAmount,
  getMeasurementValue,
} from '@modules/settings/utils/settings-options';
import type { HydrationSummary, HydrationLogFeedback } from '../types';

type Reaction = { pose: MochiPose; message: string; cue?: MochiCue };
const sleepAfterMs = 45000;
let cueCount = 0;
const newCue = (cue: Omit<MochiCue, 'id'>): MochiCue => {
  cueCount += 1;
  return { ...cue, id: `home-${cueCount}` };
};
const lastVisitKey = 'mochi.lastVisit';
const welcome = (): Reaction => {
  const hour = new Date().getHours();
  if (hour < 5 || hour >= 21) return { pose: 'sip', message: 'Winding down together.' };
  return { pose: 'hello', message: hour < 12 ? 'Morning, friend!' : 'Hi, I’m Mochi!' };
};

type Props = {
  summary: HydrationSummary;
  unit: MeasurementUnit;
  feedback?: HydrationLogFeedback;
  reminder?: string;
  onSettings: () => void;
};
export function MochiHome({ summary, unit, feedback, reminder, onSettings }: Props) {
  const reach = useRiverReach();
  const size = useMochiSize(0.57);
  const { active, motion } = useMotion();
  const [scene, setScene] = useState(0);
  const travel = Math.max(0, scene - size - 4);
  const stage = useMochiStage(travel, size);
  const sky = useSky(motion);
  const insets = useSafeAreaInsets();
  const { colors } = useTheme<AppTheme>();
  const [greeting, setGreeting] = useState(welcome);
  const [reaction, setReaction] = useState<Reaction>();
  const [swallowed, setSwallowed] = useState<string>();
  const [asleep, setAsleep] = useState(false);
  const touches = useRef(0);

  const [chat, setChat] = useState(false);
  const shownReminder = useRef<string>(undefined);
  const [openedAt] = useState(() => Date.now());
  const [previous, setPrevious] = useState({ feedbackId: feedback?.id, entries: summary.entries });
  const { goalAmount, totalAmount, remainingAmount, percent } = summary;
  const complete = goalAmount > 0 && totalAmount >= goalAmount;
  const ratio = Math.min(1, Math.max(0, percent));
  const progress = complete ? 100 : Math.min(99, Math.round(ratio * 100));
  useEffect(() => {
    if (!active) return;
    // Wait until the route transition has settled before recording a visit.
    const timer = setTimeout(() => {
      const storage = getStorage();
      const last = storage.getNumber(lastVisitKey);
      const now = Date.now();
      storage.set(lastVisitKey, now);
      setGreeting(welcome());
      if (last && now - last >= 86400000)
        setReaction({
          pose: 'hello',
          message: 'I missed you! Welcome back.',
          cue: newCue({ action: 'hug' }),
        });
      else if (reminder && shownReminder.current !== reminder) {
        shownReminder.current = reminder;
        setReaction({
          pose: 'hello',
          message: 'A little break together?',
          cue: newCue({ action: 'wave' }),
        });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [active, reminder]);

  // Compare committed rows. Re-reading the same IDs on refresh must not
  // replay a celebration, and edits never count as additional drinks.
  if (previous.entries !== summary.entries || previous.feedbackId !== feedback?.id) {
    setPrevious({ entries: summary.entries, feedbackId: feedback?.id });
    const before = new Set(previous.entries.map((e) => e.id));
    const added = summary.entries.find((e) => !before.has(e.id));
    const local = feedback && previous.feedbackId !== feedback.id;
    const previousTotal = local
      ? feedback.previousTotal
      : previous.entries.reduce((sum, e) => sum + e.amount, 0);
    if (
      local ||
      (added &&
        Date.parse(added.timestamp) >= openedAt - 60000 &&
        ['widget', 'wear_os', 'health_connect'].includes(added.source))
    ) {
      setChat(false);
      setAsleep(false);
      const amountMl = local ? feedback.amount : (added?.amount ?? 0);
      const reached = complete && previousTotal < goalAmount;
      const halfway = previousTotal < goalAmount / 2 && totalAmount >= goalAmount / 2;
      const first = previousTotal === 0;
      const finale: MochiFinale | undefined = reached
        ? 'party'
        : halfway
          ? 'leap'
          : first
            ? 'cheer'
            : undefined;
      setReaction({
        cue: newCue({ action: 'drink', amountMl, finale }),
        message: reached
          ? 'We did it!'
          : halfway
            ? 'Halfway there!'
            : first
              ? 'First sip together!'
              : mugLines[getMugShape(amountMl).kind],
        pose: complete ? 'joy' : 'sip',
      });
    } else if (
      feedback &&
      before.has(feedback.id) &&
      !summary.entries.some((e) => e.id === feedback.id)
    ) {
      setReaction({ pose: 'hello', message: 'All sorted!', cue: newCue({ action: 'nod' }) });
    }
  }
  useEffect(() => {
    if (!reaction) return;
    const { cue } = reaction;
    const timers = [setTimeout(() => setReaction(undefined), cue ? getCueMs(cue) + 1500 : 4000)];
    if (cue?.action === 'drink')
      timers.push(setTimeout(() => setSwallowed(cue.id), getDrinkMs(cue.amountMl ?? 0)));
    return () => timers.forEach(clearTimeout);
  }, [reaction]);
  const idle = motion && !reaction && !chat && !asleep;
  useEffect(() => {
    if (!idle) return;
    const timer = setTimeout(() => setAsleep(true), sleepAfterMs);
    return () => clearTimeout(timer);
  }, [idle]);
  const drinking = motion && reaction?.cue?.action === 'drink' && swallowed !== reaction.cue.id;
  const current: Reaction = chat
    ? { pose: 'hello', message: 'How’s your day?' }
    : drinking
      ? { ...reaction, message: 'Glug, glug…' }
      : (reaction ??
        (asleep
          ? { pose: 'sleep', message: 'Zzz…' }
          : complete
            ? { pose: 'joy', message: 'Goal reached!' }
            : greeting));
  const reply = (next: Reaction) => {
    setAsleep(false);
    setChat(false);
    setReaction(next);
  };
  const onGesture = (action: MochiGesture) => {
    // Let Mochi finish the drink and the celebration.
    if (reaction?.cue?.action === 'drink') return;
    touches.current += 1;
    reply({
      cue: newCue({ action }),
      message: asleep ? 'Oh! I’m awake!' : replyTo(action, touches.current),
      pose: complete ? 'joy' : 'hello',
    });
  };
  const onRiver = (x: number) => {
    if (reaction) return;
    const to = x - reach > scene / 2 ? 1 : 0;
    reply({
      cue: newCue({ action: to === stage.side ? 'peer' : 'walk', to }),
      message: 'Ooh, ripples!',
      pose: current.pose === 'sleep' ? 'hello' : current.pose,
    });
  };
  const drinkMs = drinking ? getDrinkMs(reaction.cue?.amountMl ?? 0) : 0;
  const amount = (ml: number) => formatMeasurementAmount(ml, unit);
  return (
    <View style={{ gap: 0 }}>
      <View
        style={{
          marginHorizontal: -16,
          paddingTop: insets.top,
          backgroundColor: colors.background,
        }}
      >
        <RiverWide>
          <RiverBackdrop motion={motion} ripple={stage.ripple} sky={sky} statusBar={insets.top} />
          <RiverTouch onTouch={onRiver} ripple={stage.ripple} />
        </RiverWide>
        <View pointerEvents="box-none" style={styles.titleRow}>
          <View style={[styles.titlePlate, { backgroundColor: colors.background }]}>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.onSurface }]}>
              Today
            </Text>
          </View>
          <IconButton
            icon="settings"
            accessibilityLabel="Open settings"
            onPress={onSettings}
            style={{ borderRadius: 26 }}
          />
        </View>
        <View
          onLayout={({ nativeEvent }) => setScene(nativeEvent.layout.width)}
          pointerEvents="box-none"
          style={[styles.scene, { minHeight: size + 26 }]}
        >
          <MochiPlace size={size} stage={stage} travel={travel}>
            <MochiTouchable
              label={`Mochi. ${current.message}`}
              onGesture={onGesture}
              pose={current.pose}
              size={size}
            >
              <MochiOtter
                cue={reaction?.cue}
                cupMl={summary.entries[0]?.amount}
                motion={motion}
                pose={current.pose}
                size={size}
                sky={sky}
                stage={stage}
              />
            </MochiTouchable>
          </MochiPlace>
          <BubblePlace shift={size - 20} stage={stage} style={styles.bubble}>
            <Pressable
              accessibilityHint="Tell Mochi how your day is going"
              accessibilityLabel={`${current.message} Chat with Mochi`}
              accessibilityRole="button"
              onPress={() => {
                setAsleep(false);
                setChat(!chat);
              }}
            >
              <MochiBubble message={current.message} motion={motion} right={stage.side === 1}>
                {!chat && !reaction && !asleep && <Text style={styles.hint}>Tap to chat</Text>}
              </MochiBubble>
            </Pressable>
          </BubblePlace>
        </View>
        <RiverWide front>
          <MochiShore sky={sky} />
        </RiverWide>
      </View>
      {chat && (
        <Animated.View
          entering={motion ? FadeIn.duration(150) : undefined}
          style={[styles.row, { marginBottom: 10 }]}
        >
          {(
            [
              {
                pose: 'joy',
                message: 'That makes me happy!',
                label: 'Feeling good',
                action: 'leap',
              },
              { pose: 'comfort', message: 'I’m here with you.', label: 'Tough day', action: 'hug' },
              { pose: 'sip', message: 'Let’s take it slow.', label: 'Just okay', action: 'nod' },
            ] as const
          ).map(({ action, label, ...option }) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              onPress={() => reply({ ...option, cue: newCue({ action }) })}
              style={[styles.choice, { backgroundColor: colors.primaryContainer }]}
            >
              <Text
                style={{ color: colors.onPrimaryContainer, textAlign: 'center', fontWeight: '700' }}
              >
                {label}
              </Text>
            </Pressable>
          ))}
        </Animated.View>
      )}
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={`Today's hydration. ${amount(totalAmount)} logged. ${complete ? 'Daily goal complete.' : amount(remainingAmount) + ' remaining.'}`}
        accessibilityValue={{ min: 0, max: 100, now: progress }}
        style={styles.progress}
      >
        <View style={styles.row}>
          <Text style={[styles.total, { color: colors.onSurface }]}>
            {getMeasurementValue(totalAmount, unit).toLocaleString()}
          </Text>
          <Text style={[styles.goal, { color: colors.onSurfaceVariant }]}>
            / {amount(goalAmount)}
          </Text>
        </View>
        <View style={[styles.track, { backgroundColor: colors.surfaceVariant }]}>
          <Animated.View
            // The bar fills while Mochi swallows.
            layout={
              motion
                ? LinearTransition.duration(Math.max(350, drinkMs - firstSipMs - 400)).delay(
                    drinkMs && firstSipMs,
                  )
                : undefined
            }
            style={[styles.fill, { width: `${ratio * 100}%` }]}
          />
        </View>
        <View style={[styles.row, { justifyContent: 'space-between', marginTop: 6 }]}>
          <Text style={{ color: colors.onSurfaceVariant }}>
            {complete ? 'Goal reached' : amount(remainingAmount) + ' to go'}
          </Text>
          <Text style={{ color: colors.onSurface, fontWeight: '800' }}>{progress}%</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  titlePlate: { paddingHorizontal: 16, paddingVertical: 6, borderRadius: 24 },
  title: { fontWeight: '900', fontSize: 24, letterSpacing: -0.6 },
  scene: { flexDirection: 'row', alignItems: 'center', paddingBottom: 29 },
  bubble: { flex: 1, alignSelf: 'center', marginRight: 14, marginBottom: 58, marginLeft: -6 },
  hint: { fontWeight: '600', fontSize: 12, color: '#735038', marginTop: 5, textAlign: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  choice: { flexGrow: 1, minHeight: 48, justifyContent: 'center', padding: 8, borderRadius: 16 },
  progress: { marginTop: 8 },
  total: { fontSize: 44, fontWeight: '900', letterSpacing: -1.4 },
  goal: { fontSize: 19, fontWeight: '700' },
  track: { height: 21, borderRadius: 12, overflow: 'hidden', marginTop: 4 },
  fill: {
    height: '100%',
    backgroundColor: '#5098aa',
    borderTopWidth: 4,
    borderTopColor: '#86c7d0',
    borderRadius: 12,
  },
});
