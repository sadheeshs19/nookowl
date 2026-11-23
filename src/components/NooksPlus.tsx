import { useEffect, useRef } from 'react';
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
 * a fast full turn, a pause, another fast turn. Tapping it gives an extra turn. The plus is drawn as two bars
 * (not a text character) so it spins around its exact centre. Still when Reduce Motion is on.
 */
export function NooksPlusWordmark({ size = 44, animated }: { size?: number; animated?: boolean }) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const still = !animated || reduceMotion;
  const depth = useRef(new Animated.Value(still ? 1 : 0)).current; // 0 far away, 1 in place
  const gust = useRef(new Animated.Value(0)).current; // fly-in turn plus any taps, in whole turns
  const wind = useRef(new Animated.Value(0)).current; // the repeating fast turn, 0..1 per beat
  const puff = useRef(new Animated.Value(0)).current; // 0 relaxed, 1 chest out after a spin
  const gusts = useRef(0);

  useEffect(() => {
    if (still) return;
    // Beats: pause, then one fast turn that speeds up and slows down, again and again.
    // Scheduled by hand (not Animated.loop + delay, which can stall after a round or two
    // with the native driver). Each turn goes from 0 to 1; a full turn looks upright, so resetting is seamless.
    let alive = true;
    let pause: ReturnType<typeof setTimeout>;
    const beat = () => {
      if (!alive) return;
      wind.setValue(0);
      Animated.sequence([
        Animated.timing(wind, { toValue: 1, duration: 550, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
        // Chest out: wider and a little taller, hold it proudly, then relax.
        Animated.timing(puff, { toValue: 1, duration: 220, easing: Easing.out(Easing.back(2)), useNativeDriver: true }),
        Animated.timing(puff, { toValue: 1, duration: 450, useNativeDriver: true }),
        Animated.spring(puff, { toValue: 0, friction: 5, tension: 90, useNativeDriver: true }),
      ]).start(() => {
        pause = setTimeout(beat, 1200);
      });
    };
    gusts.current = 1;
    const intro = Animated.parallel([
      Animated.timing(depth, { toValue: 1, duration: 900, delay: 200, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }),
      Animated.timing(gust, { toValue: 1, duration: 1600, delay: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]);
    intro.start();
    pause = setTimeout(beat, 3400);
    return () => {
      alive = false;
      clearTimeout(pause);
      intro.stop();
      wind.stopAnimation();
      puff.stopAnimation();
    };
  }, [depth, gust, puff, still, wind]);

  const tapGust = () => {
    if (still) return;
    haptic.select();
    gusts.current = Math.ceil(gusts.current) + 1;
    Animated.spring(depth, { toValue: 1, useNativeDriver: true }).start();
    Animated.timing(gust, { toValue: gusts.current, duration: 550, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start();
  };

  const rotate = Animated.add(gust, wind).interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'], extrapolate: 'extend' });
  const scale = depth.interpolate({ inputRange: [0, 1], outputRange: [0.1, 1] });
  const box = size * 0.5;
  const bar = size * 0.115;
  const plus = (
    <Animated.View
      style={{
        width: box, height: box, marginLeft: size * 0.1, marginTop: size * 0.06,
        opacity: depth.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
        transform: [
          { perspective: 400 },
          { scale },
          { rotate },
          { scaleX: puff.interpolate({ inputRange: [0, 1], outputRange: [1, 1.32] }) },
          { scaleY: puff.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) },
        ],
      }}
    >
      <View style={{ position: 'absolute', left: 0, right: 0, top: (box - bar) / 2, height: bar, borderRadius: bar / 2, backgroundColor: PLUS }} />
      <View style={{ position: 'absolute', top: 0, bottom: 0, left: (box - bar) / 2, width: bar, borderRadius: bar / 2, backgroundColor: PLUS }} />
    </Animated.View>
  );
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="Nooks Plus" style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
      <Text style={{ fontFamily: fonts.display, fontSize: size, lineHeight: size * 1.15, letterSpacing: -0.8, color: colors.text }}>Nooks</Text>
      {animated ? (
        <Pressable accessible={false} onPress={tapGust} hitSlop={12}>
          {plus}
        </Pressable>
      ) : (
        plus
      )}
    </View>
  );
}
