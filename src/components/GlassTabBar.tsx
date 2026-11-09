import { Platform, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
    shadowColor: '#000',
    shadowOpacity: isDark ? 0.45 : 0.3,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
  };
}

/** Tab colours on the glossy black island. */
export const ISLAND_TINT = { active: '#FFB067', inactive: 'rgba(255,255,255,0.62)' };

/**
 * Glossy black with a warm orange glow, used for the logo bar and the tab island.
 * "bar": glow in the top-right corner. "island": a soft glow along the top, so it looks right on every tab.
 */
export function GlossyBlack({ kind }: { kind: 'bar' | 'island' }) {
  const id = kind === 'bar' ? 'gbBar' : 'gbIsland';
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={`${id}Base`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={kind === 'bar' ? '#1A1A1A' : '#1F1F1F'} />
            <Stop offset="1" stopColor={kind === 'bar' ? '#0E0E0E' : '#101010'} />
          </LinearGradient>
          <RadialGradient
            id={`${id}Glow`}
            cx={kind === 'bar' ? '85%' : '50%'}
            cy={kind === 'bar' ? '0%' : '0%'}
            rx={kind === 'bar' ? '65%' : '55%'}
            ry={kind === 'bar' ? '140%' : '120%'}
          >
            <Stop offset="0" stopColor="#E8642C" stopOpacity={kind === 'bar' ? 0.55 : 0.3} />
            <Stop offset="1" stopColor="#E8642C" stopOpacity="0" />
          </RadialGradient>
          {/* A thin shine across the top edge: the glossy part */}
          <LinearGradient id={`${id}Shine`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.1" />
            <Stop offset="0.45" stopColor="#FFFFFF" stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id}Base)`} />
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id}Glow)`} />
        {kind === 'island' ? <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id}Shine)`} /> : null}
      </Svg>
    </View>
  );
}

/** The glossy black island behind the tab icons. */
export function GlassBackground() {
  if (!USE_ISLAND) return null;
  return <GlossyBlack kind="island" />;
}
