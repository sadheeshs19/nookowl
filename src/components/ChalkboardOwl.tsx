import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import Svg, { Line, Path, Rect } from 'react-native-svg';
import { useReduceMotion } from '../lib/useReduceMotion';
import { useTheme } from '../theme/ThemeProvider';
import { OwlBody } from './OwlSplash';

/** "Nice to meet you" in Japanese: what you'd say on the first day in a new class. */
const WORD = ['は', 'じ', 'め', 'ま', 'し', 'て'];

const BOARD = '#2E5B45';
const FRAME = '#7A4E2D';
const CHALK = '#F5F3EA';

/**
 * The welcome scene: a green chalkboard, and the owl as the teacher (graduation cap, chalk in its wing)
 * writing はじめまして ("nice to meet you") one character at a time. While it writes it leans towards the
 * board and its wing jiggles; then it turns to face you and the translation appears. After a pause the
 * board is wiped and it writes again. Still, with the word already written, when Reduce Motion is on.
 */
export function ChalkboardOwl({ height = 250 }: { height?: number }) {
  const { isDark } = useTheme();
  const still = useReduceMotion();
  const chars = useMemo(() => WORD.map(() => new Animated.Value(still ? 1 : 0)), [still]);
  const [meaning] = useState(() => new Animated.Value(still ? 1 : 0));
  const [lean] = useState(() => new Animated.Value(0)); // 1 = turned towards the board, writing
  const [scribble] = useState(() => new Animated.Value(0)); // small back-and-forth while writing
  const [bob] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (still) return;
    let alive = true;
    let wait: ReturnType<typeof setTimeout>;
    const jiggle = Animated.loop(
      Animated.sequence([
        Animated.timing(scribble, { toValue: 1, duration: 110, useNativeDriver: true }),
        Animated.timing(scribble, { toValue: 0, duration: 110, useNativeDriver: true }),
      ]),
    );
    const breathe = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    breathe.start();

    const write = () => {
      if (!alive) return;
      Animated.spring(lean, { toValue: 1, useNativeDriver: true, speed: 8, bounciness: 4 }).start();
      jiggle.start();
      Animated.stagger(
        420,
        chars.map((c) => Animated.timing(c, { toValue: 1, duration: 300, easing: Easing.out(Easing.quad), useNativeDriver: true })),
      ).start(({ finished }) => {
        jiggle.stop();
        scribble.setValue(0);
        if (!alive || !finished) return;
        // Done: turn to face the class and show what it means.
        Animated.spring(lean, { toValue: 0, useNativeDriver: true, speed: 6, bounciness: 8 }).start();
        Animated.timing(meaning, { toValue: 1, duration: 500, delay: 200, useNativeDriver: true }).start();
        wait = setTimeout(wipe, 5200);
      });
    };
    const wipe = () => {
      if (!alive) return;
      Animated.parallel([
        ...chars.map((c) => Animated.timing(c, { toValue: 0, duration: 450, useNativeDriver: true })),
        Animated.timing(meaning, { toValue: 0, duration: 450, useNativeDriver: true }),
      ]).start(() => {
        wait = setTimeout(write, 700);
      });
    };
    wait = setTimeout(write, 500);
    return () => {
      alive = false;
      clearTimeout(wait);
      jiggle.stop();
      breathe.stop();
      chars.forEach((c) => c.stopAnimation());
    };
  }, [bob, chars, lean, meaning, scribble, still]);

  const owlSize = height * 0.5;
  const boardHeight = height * 0.56;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="The Nooks owl, as a teacher, writing はじめまして, nice to meet you, on a chalkboard"
      style={{ height, borderRadius: 28, overflow: 'hidden', backgroundColor: isDark ? '#2A2420' : '#EFE4D3' }}
    >
      {/* The board, in its wooden frame */}
      <View
        style={{
          position: 'absolute', left: 14, right: 14, top: 14, height: boardHeight,
          borderRadius: 14, borderWidth: 7, borderColor: FRAME, backgroundColor: BOARD,
          alignItems: 'center', justifyContent: 'center', paddingRight: owlSize * 0.35, overflow: 'hidden',
        }}
      >
        {/* Old chalk smudges, so it looks like a board that's been used */}
        <Svg style={{ position: 'absolute', left: 0, top: 0 }} width="100%" height="100%">
          <Path d="M20 30 q60 -14 120 6" stroke={CHALK} strokeOpacity={0.07} strokeWidth={14} fill="none" strokeLinecap="round" />
          <Path d="M200 110 q50 10 110 -8" stroke={CHALK} strokeOpacity={0.06} strokeWidth={18} fill="none" strokeLinecap="round" />
          <Path d="M40 120 q40 -6 70 4" stroke={CHALK} strokeOpacity={0.05} strokeWidth={10} fill="none" strokeLinecap="round" />
        </Svg>
        <View style={{ flexDirection: 'row' }}>
          {WORD.map((ch, i) => (
            <Animated.Text
              key={i}
              style={{
                fontSize: boardHeight * 0.27,
                fontWeight: '600',
                color: CHALK,
                textShadowColor: 'rgba(245,243,234,0.55)',
                textShadowRadius: 3,
                opacity: chars[i].interpolate({ inputRange: [0, 1], outputRange: [0, 0.93] }),
                transform: [
                  { translateY: chars[i].interpolate({ inputRange: [0, 1], outputRange: [4, 0] }) },
                  { scale: chars[i].interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) },
                ],
              }}
            >
              {ch}
            </Animated.Text>
          ))}
        </View>
        <Animated.View style={{ opacity: meaning, transform: [{ translateY: meaning.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }}>
          <Text style={{ color: CHALK, opacity: 0.75, fontSize: 13, marginTop: 4, letterSpacing: 0.3 }}>
            hajimemashite · nice to meet you
          </Text>
        </Animated.View>
      </View>

      {/* Chalk tray under the board */}
      <View
        style={{
          position: 'absolute', left: 22, right: 22, top: 14 + boardHeight - 2, height: 8,
          borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: '#5E3B21',
        }}
      >
        <View style={{ position: 'absolute', left: 30, top: -3, width: 18, height: 5, borderRadius: 2, backgroundColor: CHALK }} />
        <View style={{ position: 'absolute', left: 54, top: -3, width: 12, height: 5, borderRadius: 2, backgroundColor: '#FDE68A' }} />
      </View>

      {/* The owl teacher: leans towards the board while writing, then turns back to the class */}
      <Animated.View
        style={{
          position: 'absolute', right: 6, bottom: -owlSize * 0.12, width: owlSize, height: owlSize,
          transform: [
            { translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) },
            { translateX: lean.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) },
            { rotate: lean.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-9deg'] }) },
          ],
        }}
      >
        <OwlBody size={owlSize} />
        {/* Graduation cap and chalk, drawn on the owl's own 200 × 200 grid */}
        <Svg width={owlSize} height={owlSize} viewBox="0 0 200 200" style={{ position: 'absolute', left: 0, top: 0 }}>
          <Path d="M76 46 L124 46 L124 60 Q100 68 76 60 Z" fill="#1F2937" />
          <Path d="M58 42 L100 24 L142 42 L100 58 Z" fill="#111827" />
          <Line x1={100} y1={41} x2={134} y2={48} stroke="#FBBF24" strokeWidth={2.5} strokeLinecap="round" />
          <Line x1={134} y1={48} x2={136} y2={64} stroke="#FBBF24" strokeWidth={3} strokeLinecap="round" />
        </Svg>
        <Animated.View
          style={{
            position: 'absolute', left: 0, top: 0, width: owlSize, height: owlSize,
            transform: [{ rotate: scribble.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-4deg'] }) }],
          }}
        >
          <Svg width={owlSize} height={owlSize} viewBox="0 0 200 200">
            <Rect x={24} y={88} width={26} height={8} rx={2} fill={CHALK} transform="rotate(-28 37 92)" />
          </Svg>
        </Animated.View>
      </Animated.View>
    </View>
  );
}
