import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../theme/ThemeProvider';

/** Height of the floating tab island. */
export const ISLAND_HEIGHT = 64;
const GAP = 10;

/** The floating glass island, on both iOS and Android. Set false to go back to the standard tab bar. */
export const USE_ISLAND = true;

/**
 * Bottom space a tab screen must leave so its content can scroll clear of the island.
 * On Android (standard tab bar) it's just the screen's normal padding.
 */
export function useTabBarSpace(normal = 0) {
  const insets = useSafeAreaInsets();
  return USE_ISLAND ? ISLAND_HEIGHT + GAP + Math.max(insets.bottom, GAP) + 8 : normal;
}

/** Style for the floating, rounded tab bar. */
export function useIslandStyle() {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  if (!USE_ISLAND) return { backgroundColor: colors.bg, borderTopColor: colors.border };
  return {
    position: 'absolute' as const,
    left: 16,
    right: 16,
    bottom: Math.max(insets.bottom, GAP),
    height: ISLAND_HEIGHT,
    paddingTop: 8,
    paddingBottom: 8,
    borderRadius: ISLAND_HEIGHT / 2,
    borderTopWidth: 0,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.1)',
    backgroundColor: 'transparent',
    overflow: 'hidden' as const,
    elevation: Platform.OS === 'android' ? 8 : 0,
    shadowColor: '#100C30',
    shadowOpacity: isDark ? 0.45 : 0.3,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
  };
}

/** Tab colours on the night-blue island. */
export const ISLAND_TINT = { active: '#FFB067', inactive: 'rgba(235,232,255,0.62)' };

// A few faint stars, fixed so they never move between tabs.
const STARS = [
  [0.1, 0.18, 0.9, 0.5], [0.3, 0.8, 0.8, 0.4], [0.52, 0.14, 1, 0.55],
  [0.69, 0.76, 0.8, 0.45], [0.83, 0.22, 0.7, 0.4], [0.94, 0.62, 0.8, 0.35],
];

/** The night-blue island behind the tab icons, with a few faint stars. */
export function GlassBackground() {
  if (!USE_ISLAND) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="island" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#1C1B3C" />
            <Stop offset="1" stopColor="#13122A" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#island)" />
        {STARS.map(([x, y, r, o], i) => (
          <Circle key={i} cx={`${x * 100}%`} cy={`${y * 100}%`} r={r} fill="#FFFFFF" opacity={o} />
        ))}
      </Svg>
    </View>
  );
}
