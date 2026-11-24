import { useEffect, useRef } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useReduceMotion } from '../lib/useReduceMotion';
import { fonts } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';

/** Nooks Plus colours: gold reads as premium and stays apart from the orange buttons. */
const GOLD = '#FBBF24';
const GOLD_TEXT = '#7C2D12';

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
 * The big "Nooks" wordmark with a gold shooting-star plus, for the top of the Nooks Plus screen.
 * The plus has a curved gold swoosh tail sweeping back towards the "s", so it always looks like it's
 * shooting forward. With `animated`, it comes out from behind the "s": small and hidden at first, then it
 * moves forward into place, growing, while the tail stretches out behind it. Then it stays there.
 * Drawn with shapes, not a text character. Still when Reduce Motion is on.
 */
export function NooksPlusWordmark({ size = 44, animated }: { size?: number; animated?: boolean }) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const still = !animated || reduceMotion;
  const fly = useRef(new Animated.Value(still ? 1 : 0)).current; // 0 behind the "s", 1 in place

  useEffect(() => {
    if (still) return;
    const intro = Animated.timing(fly, { toValue: 1, duration: 1000, delay: 300, easing: Easing.out(Easing.back(1.3)), useNativeDriver: true });
    intro.start();
    return () => intro.stop();
  }, [fly, still]);

  const box = size * 0.5; // the plus
  const half = box / 2;
  const bar = size * 0.13;
  const edge = size * 0.025; // outline around the plus
  // The tail lives in its own drawing; the plus centre sits at (headX, headY) in it.
  const tailW = size * 1.25;
  const tailH = size * 0.95;
  const headX = tailW - half;
  const headY = half;
  const tailPath = [
    `M ${headX - box * 0.12} ${headY - box * 0.42}`, // top edge where it meets the plus
    `Q ${tailW * 0.3} ${headY - box * 0.15} ${tailW * 0.02} ${tailH}`, // sweeping out to the tip
    `Q ${tailW * 0.45} ${tailH * 0.72} ${headX + box * 0.08} ${headY + box * 0.34}`, // and back along the inside
    'Z',
  ].join(' ');

  // Start: behind the middle of the "s", a little lower.
  const translateX = fly.interpolate({ inputRange: [0, 1], outputRange: [-size * 0.55, 0] });
  const translateY = fly.interpolate({ inputRange: [0, 1], outputRange: [size * 0.32, 0] });
  const scale = fly.interpolate({ inputRange: [0, 1], outputRange: [0.15, 1] });

  return (
    <View accessible accessibilityRole="header" accessibilityLabel="Nooks Plus" style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
      {/* The word sits on top, so the plus and its tail start hidden behind the "s". */}
      <Text style={{ zIndex: 1, fontFamily: fonts.display, fontSize: size, lineHeight: size * 1.15, letterSpacing: -0.8, color: colors.text }}>Nooks</Text>
      <View style={{ width: box, height: box, marginLeft: size * 0.12, marginTop: size * 0.04 }}>
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute', left: half - headX, top: 0, width: tailW, height: tailH,
            transformOrigin: `${(headX / tailW) * 100}% ${(headY / tailH) * 100}%`,
            opacity: fly.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
            transform: [{ translateX }, { translateY }, { scale: fly.interpolate({ inputRange: [0, 1], outputRange: [0.05, 1] }) }],
          }}
        >
          <Svg width={tailW} height={tailH}>
            <Defs>
              <LinearGradient id="nooksPlusTail" x1="0" y1="1" x2="1" y2="0">
                <Stop offset="0" stopColor="#FCD34D" stopOpacity={0.15} />
                <Stop offset="0.6" stopColor="#FCD34D" stopOpacity={0.75} />
                <Stop offset="1" stopColor="#FDE68A" stopOpacity={0.55} />
              </LinearGradient>
            </Defs>
            <Path d={tailPath} fill="url(#nooksPlusTail)" />
          </Svg>
        </Animated.View>
        <Animated.View style={{ position: 'absolute', left: 0, top: 0, width: box, height: box, transform: [{ translateX }, { translateY }, { scale }] }}>
          <Svg width={box} height={box}>
            <Defs>
              <LinearGradient id="nooksPlusGold" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor="#FCD34D" />
                <Stop offset="0.5" stopColor="#F59E0B" />
                <Stop offset="1" stopColor="#C2410C" />
              </LinearGradient>
            </Defs>
            <Path
              d={`M ${half - bar / 2} ${edge / 2} H ${half + bar / 2} V ${half - bar / 2} H ${box - edge / 2} V ${half + bar / 2} H ${half + bar / 2} V ${box - edge / 2} H ${half - bar / 2} V ${half + bar / 2} H ${edge / 2} V ${half - bar / 2} H ${half - bar / 2} Z`}
              fill="url(#nooksPlusGold)"
              stroke="#92400E"
              strokeWidth={edge}
              strokeLinejoin="miter"
            />
          </Svg>
        </Animated.View>
      </View>
    </View>
  );
}
