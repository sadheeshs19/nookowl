import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Modal, Pressable, Text, View } from 'react-native';
import { haptic } from '../lib/haptics';
import { fonts } from '../theme/colors';
import { ChalkboardOwl } from './ChalkboardOwl';
import { Icon, type IconName } from './icons';
import { BANNER_H, BANNER_W, LibraryBanner } from './LibraryBanner';
import { NestIcon } from './NestLogo';
import { PressableScale } from './ui';

const INK = '#1C1A2E';
const SOFT = '#6B6880';
const LINE = '#EFEDF5';
const YELLOW = '#FACC15'; // the call yellow
const ON_YELLOW = '#1C1917';

// What the owl has written on the board on page 2.
const BE_KIND = ['B', 'e', ' ', 'k', 'i', 'n', 'd'];

type Page = {
  eyebrow: string;
  title: string;
  points: { icon: IconName; tint: string; text: string }[];
  button: string;
};

const PAGES: Page[] = [
  {
    eyebrow: 'WELCOME TO NOOKS',
    title: 'Your privacy is safe with us',
    points: [
      { icon: 'lock', tint: '#2F6FB0', text: 'Your email is never shown to anyone' },
      { icon: 'phone', tint: '#3E8E5B', text: 'Calls are never recorded' },
      { icon: 'shield', tint: '#6B4FA0', text: 'We never sell your data' },
    ],
    button: 'Next',
  },
  {
    eyebrow: 'OUR ONE RULE',
    title: 'Be kind',
    points: [
      { icon: 'heart', tint: '#B83A5B', text: 'Treat everyone with respect' },
      { icon: 'close', tint: '#C2410C', text: 'No harassment or sexual content' },
      { icon: 'flag', tint: '#45506B', text: 'Report anything that feels wrong' },
    ],
    button: 'I understand',
  },
];

/**
 * Shown once, right after someone signs up: two calm pages in one card.
 * Page 1: a welcome over the owl's library and the privacy promise.
 * Page 2: the owl teacher pointing at "Be kind" on a green chalkboard, and the house rules.
 * Both pages share one layout (picture, eyebrow, title, three points, dots, button) so they feel like a set.
 */
export function PrivacyPromise({ visible, onContinue }: { visible: boolean; onContinue: () => void }) {
  const [card] = useState(() => new Animated.Value(0));
  const [content] = useState(() => new Animated.Value(1));
  const [page, setPage] = useState(0);
  const [picW, setPicW] = useState(0);

  useEffect(() => {
    if (!visible) return;
    // Always start on the first page when it opens.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPage(0);
    content.setValue(1);
    card.setValue(0);
    Animated.timing(card, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [card, content, visible]);

  // A quick cross-fade between pages.
  const goTo = (next: number) => {
    Animated.timing(content, { toValue: 0, duration: 140, useNativeDriver: true }).start(() => {
      setPage(next);
      Animated.timing(content, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    });
  };

  const p = PAGES[page];
  const picH = picW ? (picW * BANNER_H) / BANNER_W : 0;

  let picture: ReactNode = null;
  if (picH) {
    picture =
      page === 0 ? (
        <>
          <LibraryBanner />
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: -6, alignItems: 'center' }}>
            <NestIcon size={92} />
          </View>
        </>
      ) : (
        <ChalkboardOwl
          height={picH}
          word={BE_KIND}
          label="The Nooks owl, as a teacher, pointing with chalk at the words Be kind on a green chalkboard"
          rounded={false}
          point
          written
          letterScale={0.33}
        />
      );
  }

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onContinue}>
      <View style={{ flex: 1, backgroundColor: 'rgba(12,10,28,0.5)', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Animated.View
          accessibilityViewIsModal
          style={{
            width: '100%',
            maxWidth: 360,
            backgroundColor: '#FFFFFF',
            borderRadius: 28,
            overflow: 'hidden',
            shadowColor: '#000',
            shadowOpacity: 0.2,
            shadowRadius: 30,
            shadowOffset: { width: 0, height: 14 },
            elevation: 12,
            opacity: card,
            transform: [
              { translateY: card.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
              { scale: card.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
            ],
          }}
        >
          <Animated.View style={{ opacity: content }}>
            {/* The picture: same size on both pages */}
            <View
              onLayout={(e) => setPicW(e.nativeEvent.layout.width)}
              style={{ aspectRatio: BANNER_W / BANNER_H, backgroundColor: '#EFE4D3', overflow: 'hidden' }}
            >
              {picture}
            </View>

            <View style={{ paddingHorizontal: 24, paddingTop: 22 }}>
              <Text style={{ fontFamily: fonts.bodySemi, fontSize: 12, letterSpacing: 1.6, color: '#A16207' }}>{p.eyebrow}</Text>
              <Text
                accessibilityRole="header"
                style={{ fontFamily: fonts.display, fontSize: 26, lineHeight: 31, letterSpacing: -0.4, color: INK, marginTop: 6 }}
              >
                {p.title}
              </Text>

              <View style={{ marginTop: 16, borderTopWidth: 1, borderTopColor: LINE }}>
                {p.points.map((pt) => (
                  <View
                    key={pt.text}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: LINE }}
                  >
                    <View
                      style={{
                        width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center',
                        backgroundColor: pt.tint + '1A',
                      }}
                    >
                      <Icon name={pt.icon} size={16} color={pt.tint} strokeWidth={2.2} />
                    </View>
                    <Text style={{ flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 20, color: INK }}>{pt.text}</Text>
                  </View>
                ))}
              </View>
            </View>
          </Animated.View>

          <View style={{ paddingHorizontal: 24, paddingTop: 18, paddingBottom: 20, gap: 14 }}>
            {/* Which page you're on */}
            <View style={{ flexDirection: 'row', gap: 6, alignSelf: 'center' }} accessibilityElementsHidden>
              {PAGES.map((_, i) => (
                <View key={i} style={{ width: page === i ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: page === i ? YELLOW : '#E5E2EE' }} />
              ))}
            </View>

            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={page === 0 ? 'Next' : 'I understand, continue'}
              onPress={() => {
                if (page === 0) {
                  haptic.select();
                  goTo(1);
                  return;
                }
                haptic.success();
                onContinue();
              }}
              style={{ minHeight: 52, borderRadius: 999, backgroundColor: YELLOW, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={{ fontFamily: fonts.bodySemi, fontSize: 17, color: ON_YELLOW }}>{p.button}</Text>
            </PressableScale>

            {/* Step back to page 1 (keeps the layout the same height on both pages) */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back"
              disabled={page === 0}
              onPress={() => goTo(0)}
              hitSlop={8}
              style={{ alignSelf: 'center', opacity: page === 0 ? 0 : 1 }}
            >
              <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 14, color: SOFT }}>Back</Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}
