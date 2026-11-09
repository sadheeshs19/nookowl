import { requireOptionalNativeModule } from 'expo';
import type { ComponentType } from 'react';
import { Platform, StyleSheet, View, type ViewProps } from 'react-native';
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

/** Tab colours on the frosted black island. */
export const ISLAND_TINT = { active: '#FFB067', inactive: 'rgba(255,255,255,0.62)' };

// Real blur needs a native part that older test builds of the app don't have.
// Without it we draw a nearly solid black glass instead.
let BlurView: ComponentType<ViewProps & { intensity?: number; tint?: string }> | null = null;
if (Platform.OS === 'ios' && requireOptionalNativeModule('ExpoBlur')) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    BlurView = require('expo-blur').BlurView;
  } catch {
    BlurView = null;
  }
}

/** Frosted black glass: blurs whatever scrolls behind it. Used for the logo bar and the tab island. */
export function FrostedBlack() {
  if (BlurView) {
    return (
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <BlurView intensity={70} tint="systemChromeMaterialDark" style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(18,18,18,0.55)' }]} />
      </View>
    );
  }
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(24,24,24,0.94)' }]} />;
}

/** The frosted black island behind the tab icons. */
export function GlassBackground() {
  if (!USE_ISLAND) return null;
  return <FrostedBlack />;
}
