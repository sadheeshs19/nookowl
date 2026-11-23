import { useCallback, useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, Text, View } from 'react-native';
import { haptic } from '../lib/haptics';
import { useReduceMotion } from '../lib/useReduceMotion';
import { fonts } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';

/** Nooks Plus colours: gold reads as premium and stays apart from the orange buttons. */
const GOLD = '#FBBF24';
const GOLD_TEXT = '#7C2D12';
const PLUS = '#F59E0B';

/**
 * The Nooks Plus badge: "Nooks+" on a gold pill (same in every theme). `size` is its
 * height. Decorative by default; pass `label` where it carries meaning on its own.
 */
export function NooksPlusBadge({ size = 20, label }: { size?: number; label?: string }) {
  return (
    <View
      accessible={!!label}
      accessibilityLabel={label}
      accessibilityElementsHidden={!label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
      style={{
        height: size,
        paddingHorizontal: size * 0.42,
        borderRadius: size / 2,
        backgroundColor: GOLD,
        alignItems: 'center',
        justifyContent: 'center',
        alignSelf: 'center',
      }}
    >
      <Text
        allowFontScaling={false}
        style={{ fontFamily: fonts.display, fontSize: size * 0.6, lineHeight: size * 0.78, color: GOLD_TEXT, letterSpacing: -0.2 }}
      >
        Nooks+
      </Text>
    </View>
  );
}

/**
 * The big "Nooks" wordmark with a raised gold plus, for the top of the Nooks Plus screen.
 * With `animated`, the plus spins in, slows down and settles with a small bounce; tapping it spins it again.
 * It stays still when the phone's Reduce Motion setting is on.
 */
export function NooksPlusWordmark({ size = 44, animated }: { size?: number; animated?: boolean }) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const turn = useRef(new Animated.Value(animated && !reduceMotion ? 0 : 1)).current;
  const pop = useRef(new Animated.Value(animated && !reduceMotion ? 0 : 1)).current;

  const spin = useCallback(() => {
    if (reduceMotion) return;
    turn.setValue(0);
    pop.setValue(0.4);
    Animated.parallel([
      // Two and a quarter turns that slow right down, then a tiny overshoot back to upright.
      Animated.timing(turn, { toValue: 1, duration: 1400, easing: Easing.bezier(0.15, 0.85, 0.3, 1.12), useNativeDriver: true }),
      Animated.spring(pop, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true }),
    ]).start();
  }, [pop, reduceMotion, turn]);

  useEffect(() => {
    if (!animated) return;
    const t = setTimeout(spin, 250);
    return () => clearTimeout(t);
  }, [animated, spin]);

  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ['-90deg', '720deg'] });
  const plus = (
    <Animated.Text
      style={{
        fontFamily: fonts.display, fontSize: size * 0.68, lineHeight: size * 0.8, color: PLUS, marginLeft: 2,
        transform: [{ rotate }, { scale: pop }],
      }}
    >
      +
    </Animated.Text>
  );
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="Nooks Plus" style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
      <Text style={{ fontFamily: fonts.display, fontSize: size, lineHeight: size * 1.15, letterSpacing: -0.8, color: colors.text }}>Nooks</Text>
      {animated ? (
        <Pressable
          accessible={false}
          onPress={() => {
            haptic.select();
            spin();
          }}
          hitSlop={12}
        >
          {plus}
        </Pressable>
      ) : (
        plus
      )}
    </View>
  );
}
