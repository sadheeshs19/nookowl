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
 * With `animated`, the plus flies in from the back while spinning, then keeps going in beats:
 * a quick spin, a pause, another spin. Tapping it gives an extra spin.
 * It stays still when the phone's Reduce Motion setting is on.
 */
export function NooksPlusWordmark({ size = 44, animated }: { size?: number; animated?: boolean }) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const still = !animated || reduceMotion;
  // turn counts whole spins (1 = one full turn); depth goes 0 (far away) to 1 (in place).
  const turn = useRef(new Animated.Value(0)).current;
  const depth = useRef(new Animated.Value(still ? 1 : 0)).current;
  const spins = useRef(0);
  const loop = useRef<Animated.CompositeAnimation | null>(null);

  const beat = useCallback(() => {
    spins.current += 1;
    return Animated.timing(turn, { toValue: spins.current, duration: 650, easing: Easing.inOut(Easing.cubic), useNativeDriver: true });
  }, [turn]);

  const startBeats = useCallback(() => {
    const next = () => {
      loop.current = Animated.sequence([Animated.delay(1800), beat()]);
      loop.current.start(({ finished }) => {
        if (finished) next();
      });
    };
    next();
  }, [beat]);

  useEffect(() => {
    if (still) return;
    // Fly in from the back while spinning twice, settle, then spin in beats.
    spins.current = 2;
    const intro = Animated.parallel([
      Animated.timing(depth, { toValue: 1, duration: 900, delay: 200, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }),
      Animated.timing(turn, { toValue: 2, duration: 1100, delay: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]);
    loop.current = intro;
    intro.start(({ finished }) => {
      if (finished) startBeats();
    });
    return () => loop.current?.stop();
  }, [depth, startBeats, still, turn]);

  const tapSpin = () => {
    if (still) return;
    haptic.select();
    loop.current?.stop();
    Animated.spring(depth, { toValue: 1, useNativeDriver: true }).start();
    beat().start(({ finished }) => {
      if (finished) startBeats();
    });
  };

  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'], extrapolate: 'extend' });
  const scale = depth.interpolate({ inputRange: [0, 1], outputRange: [0.1, 1] });
  const plus = (
    <Animated.Text
      style={{
        fontFamily: fonts.display, fontSize: size * 1.05, lineHeight: size * 1.1, color: PLUS, marginLeft: 3, marginTop: -size * 0.14,
        opacity: depth.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
        transform: [{ perspective: 400 }, { scale }, { rotate }],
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
          onPress={tapSpin}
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
