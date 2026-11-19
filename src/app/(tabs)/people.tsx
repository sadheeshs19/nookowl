import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Animated, Image, PanResponder, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PersonCardSkeleton } from '../../components/Skeleton';
import { useTabBarSpace } from '../../components/GlassTabBar';
import { Icon } from '../../components/icons';
import { GenderAge } from '../../components/GenderAge';
import { NightCover } from '../../components/NightCover';
import { Avatar, Button, Empty, Segmented, T, PressableScale } from '../../components/ui';
import { LanguageSheet } from '../../components/LanguagePicker';
import { CallRequestsList, useCallRequests } from '../../components/CallRequestsList';
import { getOrStartConversation, getPeopleOpenToCalls, sendCallRequest } from '../../lib/api';
import { CreditsPill } from '../../components/CreditsSheet';
import { useAuth } from '../../lib/auth';
import { useCredits } from '../../lib/credits';
import { profileImageUrl } from '../../lib/images';
import type { Profile } from '../../lib/types';
import { fonts } from '../../theme/colors';
import { useTheme } from '../../theme/ThemeProvider';
import { haptic } from '../../lib/haptics';

const SWIPE_AT = 110;

type Section = 'discover' | 'requests';

/** Where the People language filter is remembered on this phone. */
const FILTER_KEY = 'people.filter.languages';

/**
 * The cards to show: with a language filter, only people who speak at least one of those
 * languages. Without one, everyone, with people who share a language with me first.
 */
function arrange(people: Profile[], filter: string[], mine: string[]) {
  const speaks = (p: Profile, langs: string[]) => p.languages.some((l) => langs.includes(l));
  if (filter.length) return people.filter((p) => speaks(p, filter));
  if (!mine.length) return people;
  return [...people.filter((p) => speaks(p, mine)), ...people.filter((p) => !speaks(p, mine))];
}

export default function People() {
  const { colors } = useTheme();
  const tabSpace = useTabBarSpace(8);
  // People has two sections: Discover (swipe cards) and Requests (call requests sent to me).
  // A push notification or link can open Requests with ?section=requests.
  const params = useLocalSearchParams<{ section?: string }>();
  const [section, setSection] = useState<Section>(params.section === 'requests' ? 'requests' : 'discover');
  const [lastParam, setLastParam] = useState(params.section);
  if (params.section !== lastParam) {
    setLastParam(params.section);
    if (params.section === 'requests' || params.section === 'discover') setSection(params.section);
  }
  const requests = useCallRequests();
  const { profile: me } = useAuth();
  const { credits, openSheet } = useCredits();
  const [people, setPeople] = useState<Profile[]>([]);
  const [index, setIndex] = useState(0);
  // Language filter for Discover, remembered between visits.
  const [langFilter, setLangFilter] = useState<string[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(FILTER_KEY)
      .then((v) => {
        const saved = v ? (JSON.parse(v) as unknown) : null;
        if (Array.isArray(saved)) setLangFilter(saved.filter((x): x is string => typeof x === 'string'));
      })
      .catch(() => {});
  }, []);
  const changeFilter = (langs: string[]) => {
    setLangFilter(langs);
    setIndex(0);
    AsyncStorage.setItem(FILTER_KEY, JSON.stringify(langs)).catch(() => {});
  };
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [x] = useState(() => new Animated.Value(0));
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setPeople(await getPeopleOpenToCalls());
      setIndex(0);
    } catch (e) {
      Alert.alert('Could not load people', e instanceof Error ? e.message : '');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const shown = useMemo(() => arrange(people, langFilter, me?.languages ?? []), [people, langFilter, me?.languages]);
  const current = shown[index];
  const next = shown[index + 1];

  const showToast = (text: string) => {
    setToast(text);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  };

  const advance = useCallback(
    (dir: 1 | -1) => {
      const person = shown[index];
      haptic.swipe();
      Animated.spring(x, { toValue: dir * 560, useNativeDriver: true, speed: 18, bounciness: 0, restDisplacementThreshold: 20, restSpeedThreshold: 20 }).start(() => {
        x.setValue(0);
        setIndex((i) => i + 1);
      });
      if (dir === 1 && person) {
        if (credits && credits.total_seconds < 60) {
          openSheet('You need at least a minute of call time to send a call request. Watch a short ad to get more.');
          return;
        }
        sendCallRequest(person.id)
          .then(() => {
            haptic.success();
            showToast(`Call request sent to ${person.username}. We’ll ring you if they accept.`);
          })
          .catch((e) => {
            haptic.warn();
            showToast(e instanceof Error ? e.message : 'Could not send the request.');
          });
      }
    },
    [credits, index, openSheet, shown, x],
  );

  // The gesture handler is created once; it calls the latest `advance` through a ref.
  const advanceRef = useRef(advance);
  useEffect(() => {
    advanceRef.current = advance;
  });
  // The ref is only read inside gesture callbacks, never during render.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderMove: (_e, g) => x.setValue(g.dx),
      onPanResponderRelease: (_e, g) => {
        if (g.dx > SWIPE_AT) advanceRef.current(1);
        else if (g.dx < -SWIPE_AT) advanceRef.current(-1);
        else Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();
      },
      onPanResponderTerminate: () => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(),
    }),
  );

  const chat = async () => {
    if (!current) return;
    try {
      const conv = await getOrStartConversation(current.id);
      router.push({ pathname: '/chat/[id]', params: { id: conv.id } });
    } catch (e) {
      Alert.alert('Could not start a chat', e instanceof Error ? e.message : '');
    }
  };

  const rotate = x.interpolate({ inputRange: [-300, 0, 300], outputRange: ['-16deg', '0deg', '16deg'] });
  const reqOpacity = x.interpolate({ inputRange: [0, SWIPE_AT], outputRange: [0, 1], extrapolate: 'clamp' });
  const passOpacity = x.interpolate({ inputRange: [-SWIPE_AT, 0], outputRange: [1, 0], extrapolate: 'clamp' });

  const header = (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <T variant="title">People</T>
          {section === 'discover' ? <T muted>Swipe right to send a call request</T> : null}
        </View>
        <CreditsPill seconds={credits?.total_seconds} onPress={() => openSheet()} />
      </View>
      <Segmented
        value={section}
        onChange={setSection}
        options={[
          { key: 'discover', label: 'Discover' },
          { key: 'requests', label: requests.list.length ? `Requests · ${requests.list.length}` : 'Requests' },
        ]}
      />
      {section === 'discover' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`Language filter: ${langFilter.length ? langFilter.join(', ') : 'any language'}`}
            accessibilityHint="Choose which languages the people you see speak"
            onPress={() => setFilterOpen(true)}
            feedback="select"
            scaleTo={0.96}
            style={{
              flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12,
              borderRadius: 999, backgroundColor: langFilter.length ? colors.accent : colors.fill, maxWidth: '85%',
            }}
          >
            <Icon name="filter" size={16} color={langFilter.length ? colors.onAccent : colors.text} />
            <Text
              numberOfLines={1}
              style={{ fontFamily: fonts.bodyMedium, fontSize: 14, color: langFilter.length ? colors.onAccent : colors.text, flexShrink: 1 }}
            >
              {langFilter.length ? langFilter.join(', ') : 'Any language'}
            </Text>
            <Icon name="chevronDown" size={16} color={langFilter.length ? colors.onAccent : colors.muted} />
          </PressableScale>
          {langFilter.length ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear language filter" hitSlop={8} onPress={() => changeFilter([])}>
              <T variant="small" style={{ color: colors.accent }}>Clear</T>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <LanguageSheet
        visible={filterOpen}
        value={langFilter}
        onChange={changeFilter}
        onClose={() => setFilterOpen(false)}
        title="People who speak"
        footerNote="Leave empty to see everyone. People who share a language with you always come first."
      />
    </View>
  );

  if (section === 'requests') {
    return (
      <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
        <CallRequestsList
          list={requests.list}
          loading={requests.loading}
          reload={requests.reload}
          header={header}
          bottomSpace={tabSpace + 12}
          onDiscover={() => setSection('discover')}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg, paddingBottom: tabSpace - 8 }}>
      <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14 }}>{header}</View>

      {!me?.open_to_calls ? (
        <View style={{ marginHorizontal: 20, marginBottom: 10, padding: 12, borderRadius: 14, backgroundColor: colors.noticeBg }}>
          <T variant="small" style={{ color: colors.noticeFg }}>
            You’re hidden from this list. Turn on “Open to calls” in Profile so people can find you too.
          </T>
        </View>
      ) : null}

      <View style={{ flex: 1, marginHorizontal: 20 }}>
        {loading ? (
          <PersonCardSkeleton />
        ) : !current && langFilter.length && people.length > shown.length ? (
          // The filter hides everyone left: offer the way back instead of a dead end.
          <Empty
            title={`No one else who speaks ${langFilter.join(' or ')} is free right now`}
            body={`${people.length - shown.length} ${people.length - shown.length === 1 ? 'person who speaks another language is' : 'people who speak other languages are'} open to calls.`}
            action={<Button title="Show everyone" kind="secondary" onPress={() => changeFilter([])} />}
          />
        ) : !current ? (
          <Empty
            title="That’s everyone for now"
            body="New people turn on calls all the time. Check back soon, or post a topic."
            action={<Button title="Refresh" kind="secondary" onPress={load} />}
          />
        ) : (
          <>
            {next ? (
              <View
                style={{
                  position: 'absolute', left: 12, right: 12, top: 14, bottom: 0,
                  borderRadius: 28, backgroundColor: colors.card,
                  opacity: 0.7, alignItems: 'center', paddingTop: 40,
                }}
              >
                <Avatar name={next.username} path={next.avatar_path} size={88} />
              </View>
            ) : null}
            <Animated.View
              {...pan.panHandlers}
              accessible
              accessibilityLabel={`Profile of ${current.username}`}
              accessibilityActions={[{ name: 'activate', label: 'Send call request' }]}
              style={{
                position: 'absolute', left: 0, right: 0, top: 0, bottom: 14,
                borderRadius: 28, backgroundColor: colors.card,
                padding: 22, paddingTop: 0, alignItems: 'center', gap: 12, overflow: 'hidden',
                shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 3,
                transform: [{ translateX: x }, { rotate }],
              }}
            >
              <Animated.Text style={[stamp, { left: 20, color: colors.online, borderColor: colors.online, opacity: reqOpacity, transform: [{ rotate: '-12deg' }] }]}>
                CALL REQUEST
              </Animated.Text>
              <Animated.Text style={[stamp, { right: 20, color: colors.muted, borderColor: colors.muted, opacity: passOpacity, transform: [{ rotate: '12deg' }] }]}>
                PASS
              </Animated.Text>
              <View style={{ alignSelf: 'stretch', marginHorizontal: -22, height: 130, backgroundColor: colors.surface }}>
                {current.cover_path ? (
                  <Image source={{ uri: profileImageUrl(current.cover_path)! }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                ) : (
                  <NightCover seed={current.id} />
                )}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`View ${current.username}’s full profile`}
                onPress={() => router.push({ pathname: '/user/[id]', params: { id: current.id } })}
                style={{ alignItems: 'center', gap: 12 }}
              >
                <View style={{ marginTop: -64, padding: 4, borderRadius: 60, backgroundColor: colors.card }}>
                  <Avatar name={current.username} path={current.avatar_path} size={104} />
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <T variant="heading">{current.username}</T>
                  <GenderAge gender={current.gender} age={current.age} size="large" />
                </View>
              </Pressable>
              <T variant="small" muted>{[current.city, 'open for calls'].filter(Boolean).join(' · ')}</T>
              {current.bio ? <T style={{ textAlign: 'center' }}>{current.bio}</T> : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 }}>
                {[...current.languages, ...current.interests].slice(0, 6).map((tag) => (
                  <View key={tag} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.surface }}>
                    <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.text }}>{tag}</Text>
                  </View>
                ))}
              </View>
            </Animated.View>
          </>
        )}

        {toast ? (
          <View accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 0, right: 0, top: 8, padding: 12, borderRadius: 14, backgroundColor: colors.chipOnBg }}>
            <Text style={{ fontFamily: fonts.body, fontSize: 14, color: colors.chipOnFg }}>{toast}</Text>
          </View>
        ) : null}
      </View>

      {current ? (
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', gap: 28, paddingVertical: 14 }}>
          <RoundButton label="Pass" icon="close" onPress={() => advance(-1)} />
          <RoundButton label="Call request" icon="phone" big onPress={() => advance(1)} />
          {current.allow_card_chats !== false ? <RoundButton label="Chat" icon="message" onPress={chat} /> : null}
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const stamp = {
  position: 'absolute' as const,
  top: 22,
  paddingHorizontal: 10,
  paddingVertical: 4,
  borderWidth: 2.5,
  borderRadius: 8,
  fontFamily: fonts.bodyBold,
  fontSize: 15,
  letterSpacing: 1,
  zIndex: 2,
};

function RoundButton({ label, icon, onPress, big, tint }: { label: string; icon: 'close' | 'phone' | 'message'; onPress: () => void; big?: boolean; tint?: string }) {
  const { colors } = useTheme();
  const size = big ? 72 : 60;
  return (
    <View style={{ alignItems: 'center', gap: 6 }}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        scaleTo={0.9}
        style={{
          width: size, height: size, borderRadius: size / 2,
          alignItems: 'center', justifyContent: 'center',
          backgroundColor: big ? colors.accent : colors.card,
          shadowColor: big ? colors.accent : '#000', shadowOpacity: big ? 0.35 : 0.08, shadowRadius: big ? 14 : 10,
          shadowOffset: { width: 0, height: 6 }, elevation: big ? 6 : 2,
        }}
      >
        <Icon name={icon} size={big ? 28 : 24} color={big ? colors.onAccent : tint ?? colors.text} />
      </PressableScale>
      <T variant="small" muted>{label}</T>
    </View>
  );
}
