import { useContext } from 'react';
import { useWindowDimensions } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

/** Lines of text stay easy to read on tablets, foldables and sideways phones. */
const widestPage = 640;

/** How wide a page is, clear of a camera or navigation bar at the side. */
export const usePageWidth = (): number => {
  const { width } = useWindowDimensions();
  const insets = useContext(SafeAreaInsetsContext);
  return Math.min(widestPage, width - 2 * Math.max(insets?.left ?? 0, insets?.right ?? 0));
};
