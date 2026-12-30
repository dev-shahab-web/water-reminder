import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';

import { MochiOtter } from '@modules/hydration/components/mochi-otter';
import {
  MochiShore,
  RiverBackdrop,
  useMochiMotion,
} from '@modules/hydration/components/mochi-river';

import { usePremiumStyle, type PremiumColors } from './premium-style';

const water = '#5098aa';

/** Mochi between the two things Plus adds: a widget and a watch. */
export function PremiumArtwork({ compact = false }: { compact?: boolean }) {
  const { colors, styles } = usePremiumStyle(createStyles);
  const { motion } = useMochiMotion();
  const height = compact ? 158 : 196;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.art, { height }]}
    >
      <RiverBackdrop />
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 400 180">
        <G transform="translate(16 38) rotate(-7 60 45)">
          <Rect width="116" height="92" rx="20" fill={colors.surface} stroke={colors.border} />
          <SvgText x="14" y="24" fill={colors.muted} fontSize="10" fontWeight="700">
            Today
          </SvgText>
          <SvgText x="14" y="48" fill={colors.text} fontSize="22" fontWeight="900">
            1,500
          </SvgText>
          <SvgText x="79" y="48" fill={colors.muted} fontSize="11">
            ml
          </SvgText>
          <Rect x="14" y="57" width="88" height="8" rx="4" fill={colors.raised} />
          <Rect x="14" y="57" width="66" height="8" rx="4" fill={water} />
          <SvgText x="14" y="81" fill={colors.accent} fontSize="11" fontWeight="700">
            + Add water
          </SvgText>
        </G>
        <G transform="translate(300 24) rotate(9 32 62)">
          <Rect x="17" y="0" width="34" height="126" rx="13" fill="#b5532c" />
          <Rect x="0" y="22" width="68" height="82" rx="24" fill="#50382d" />
          <Rect x="4" y="26" width="60" height="74" rx="21" fill={colors.surface} />
          <Circle cx="34" cy="63" r="21" stroke={colors.raised} strokeWidth="6" fill="none" />
          <Path
            d="M34 42 A21 21 0 1 1 13 63"
            stroke={water}
            strokeWidth="6"
            strokeLinecap="round"
            fill="none"
          />
          <SvgText
            x="34"
            y="68"
            textAnchor="middle"
            fill={colors.text}
            fontWeight="900"
            fontSize="12"
          >
            75%
          </SvgText>
        </G>
      </Svg>
      <MochiOtter motion={motion} pose="joy" size={height - 18} />
      <MochiShore height={34} />
    </View>
  );
}

const createStyles = (colors: PremiumColors) =>
  StyleSheet.create({
    art: {
      alignItems: 'center',
      backgroundColor: colors.background,
      justifyContent: 'flex-end',
      marginBottom: 10,
      marginHorizontal: -24,
      overflow: 'hidden',
      paddingBottom: 12,
    },
  });
