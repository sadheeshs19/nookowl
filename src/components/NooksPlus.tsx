import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, Stop } from 'react-native-svg';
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
 * With `animated`, the plus shoots in like a shooting star: it comes from the lower right, grows as it
 * comes to the front, spins, and trails a fading gold tail that shrinks away as it lands. Then it keeps
 * going in beats: a full turn, a pause, another turn. Tapping it gives an extra turn. The plus is drawn
 * as two bars (not a text character) so it spins around its exact centre. Still when Reduce Motion is on.
 */
export function NooksPlusWordmark({ size = 44, animated }: { size?: number; animated?: boolean }) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const still = !animated || reduceMotion;
  const fly = useRef(new Animated.Value(still ? 1 : 0)).current; // 0 far off with its tail, 1 landed
  const gust = useRef(new Animated.Value(0)).current; // fly-in turn plus any taps, in whole turns
  const wind = useRef(new Animated.Value(0)).current; // the repeating turn, 0..1 per beat
  const gusts = useRef(0);

  useEffect(() => {
    if (still) return;
    // Beats: pause, then one turn that speeds up and slows down, again and again.
    // Scheduled by hand (not Animated.loop + delay, which can stall with the native driver).
    // Each turn goes from 0 to 1; a full turn looks upright, so resetting is seamless.
    let alive = true;
    let pause: ReturnType<typeof setTimeout>;
    const beat = () => {
      if (!alive) return;
      wind.setValue(0);
      Animated.timing(wind, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start(() => {
        pause = setTimeout(beat, 1600);
      });
    };
    gusts.current = 2;
    const intro = Animated.parallel([
      Animated.timing(fly, { toValue: 1, duration: 1100, delay: 250, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(gust, { toValue: 2, duration: 1300, delay: 250, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]);
    intro.start();
    pause = setTimeout(beat, 3400);
    return () => {
      alive = false;
      clearTimeout(pause);
      intro.stop();
      wind.stopAnimation();
    };
  }, [fly, gust, still, wind]);

  const tapGust = () => {
    if (still) return;
    haptic.select();
    gusts.current = Math.ceil(gusts.current) + 1;
    Animated.spring(fly, { toValue: 1, useNativeDriver: true }).start();
    Animated.timing(gust, { toValue: gusts.current, duration: 900, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start();
  };

  const box = size * 0.5;
  const bar = size * 0.115;
  // Where it starts: down and to the right, so the tail never crosses the word "Nooks".
  const dx = size * 2.6;
  const dy = size * 1.0;
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  const tailLength = size * 2.4;
  const tailWidth = bar * 1.3;
  const translateX = fly.interpolate({ inputRange: [0, 1], outputRange: [dx, 0] });
  const translateY = fly.interpolate({ inputRange: [0, 1], outputRange: [dy, 0] });
  const rotate = Animated.add(gust, wind).interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'], extrapolate: 'extend' });
  const scale = fly.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] });

  const star = (
    <View style={{ width: box, height: box, marginLeft: size * 0.1, marginTop: size * 0.06 }}>
      {/* The tail: a gold streak that fades out behind the plus and shrinks to nothing as it lands. */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute', left: box / 2, top: (box - tailWidth) / 2, width: tailLength, height: tailWidth,
          transformOrigin: 'left center',
          opacity: fly.interpolate({ inputRange: [0, 0.08, 0.75, 1], outputRange: [0, 1, 0.8, 0] }),
          transform: [
            { translateX },
            { translateY },
            { rotate: `${angle}deg` },
            { scaleX: fly.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.4, 1, 0] }) },
          ],
        }}
      >
        <Svg width={tailLength} height={tailWidth}>
          <Defs>
            <LinearGradient id="nooksPlusTail" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={PLUS} stopOpacity={0.95} />
              <Stop offset="1" stopColor={PLUS} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Polygon points={`0,0 ${tailLength},${tailWidth / 2} 0,${tailWidth}`} fill="url(#nooksPlusTail)" />
        </Svg>
      </Animated.View>
      <Animated.View
        style={{
          position: 'absolute', left: 0, top: 0, width: box, height: box,
          opacity: fly.interpolate({ inputRange: [0, 0.12, 1], outputRange: [0, 1, 1] }),
          transform: [{ translateX }, { translateY }, { scale }, { rotate }],
        }}
      >
        <View style={{ position: 'absolute', left: 0, right: 0, top: (box - bar) / 2, height: bar, backgroundColor: PLUS }} />
        <View style={{ position: 'absolute', top: 0, bottom: 0, left: (box - bar) / 2, width: bar, backgroundColor: PLUS }} />
      </Animated.View>
    </View>
  );
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="Nooks Plus" style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
      <Text style={{ fontFamily: fonts.display, fontSize: size, lineHeight: size * 1.15, letterSpacing: -0.8, color: colors.text }}>Nooks</Text>
      {animated ? (
        <Pressable accessible={false} onPress={tapGust} hitSlop={12}>
          {star}
        </Pressable>
      ) : (
        star
      )}
    </View>
  );
}
