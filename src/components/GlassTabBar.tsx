import { BlurView } from 'expo-blur';
import type { ComponentRef, RefObject } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';

/** Height of the floating tab island. */
export const ISLAND_HEIGHT = 64;
const GAP = 10;

/** The floating glass island, on both iOS and Android. Set false to go back to the standard tab bar. */
export const USE_ISLAND = true;

/**
 * Dock the island to the bottom edge as a full-width bar (true), or float it
 * above the bottom as a rounded pill (false). Colours stay the same either way.
 */
export const DOCKED = true;

/** Height of the docked bar, not counting the phone's bottom safe area. */
const DOCKED_HEIGHT = 60;

/**
 * Bottom space a tab screen must leave so its content can scroll clear of the island.
 * When the bar is docked it takes its own space, so it's just the screen's normal padding.
 */
export function useTabBarSpace(normal = 0) {
  const insets = useSafeAreaInsets();
  return USE_ISLAND && !DOCKED ? ISLAND_HEIGHT + GAP + Math.max(insets.bottom, GAP) + 8 : normal;
}

/** Style for the tab bar: docked to the bottom, or the floating rounded island. */
export function useIslandStyle() {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  if (!USE_ISLAND) return { backgroundColor: colors.bg, borderTopColor: colors.border };
  if (DOCKED) {
    return {
      height: DOCKED_HEIGHT + insets.bottom,
      paddingTop: 8,
      paddingBottom: Math.max(insets.bottom, 8),
      // A hairline on the white bar (light mode) so it doesn't melt into the page.
      borderTopWidth: isDark ? 0 : StyleSheet.hairlineWidth,
      borderTopColor: colors.border2,
      backgroundColor: colors.bar,
      elevation: 0,
      shadowOpacity: 0,
    };
  }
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

/** Unselected tabs on the island (the selected one uses the theme's `tabOn`). */
export const TAB_OFF = 'rgba(255,255,255,0.6)';

/**
 * The theme's solid bar colour, used behind the logo bar and the tab island.
 * One flat colour, no gradient or glow: calm to look at for a long time.
 */
export function BarBackground() {
  const { colors } = useTheme();
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bar }]} />;
}

/**
 * Frosted glass behind the logo bar: white glass in light mode, smoky glass in dark mode,
 * with a hairline at the bottom edge. Content scrolling underneath shows through, blurred.
 * On Android, pass `blurTarget` (a ref to the BlurTargetView wrapping the scrolling content),
 * since Android can only blur views inside a BlurTargetView.
 */
export function GlassTopBackground({ blurTarget }: { blurTarget?: RefObject<ComponentRef<typeof View> | null> }) {
  const { colors, isDark } = useTheme();
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <BlurView
        style={StyleSheet.absoluteFill}
        tint={isDark ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight'}
        intensity={isDark ? 70 : 80}
        blurMethod="dimezisBlurViewSdk31Plus"
        blurTarget={blurTarget}
      />
      {/* A little extra white so it reads as glass even where Android can't blur. */}
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: isDark ? 'rgba(32,29,26,0.55)' : 'rgba(255,253,249,0.6)' },
        ]}
      />
      <View
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: colors.border2 }}
      />
    </View>
  );
}

/** The island behind the tab icons. */
export function GlassBackground() {
  if (!USE_ISLAND) return null;
  return <BarBackground />;
}
