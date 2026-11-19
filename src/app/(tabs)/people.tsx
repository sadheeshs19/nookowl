import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Animated, Image, Modal, PanResponder, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PersonCardSkeleton } from '../../components/Skeleton';
import { useTabBarSpace } from '../../components/GlassTabBar';
import { Icon } from '../../components/icons';
import { GenderAge } from '../../components/GenderAge';
import { NightCover } from '../../components/NightCover';
import { Avatar, Button, Chip, Empty, Segmented, T, PressableScale } from '../../components/ui';
import { LanguageSheet } from '../../components/LanguagePicker';
import { OwlPlusMark } from '../../components/OwlPlusMark';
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

/** Where the People filters are remembered on this phone. */
const FILTER_KEY = 'people.filter.languages';
const AGE_KEY = 'people.filter.age';

/** Age ranges for the Owl Plus age filter. */
type AgeRange = { label: string; min: number; max: number };
const AGE_RANGES: AgeRange[] = [
  { label: '18–24', min: 18, max: 24 },
  { label: '25–34', min: 25, max: 34 },
  { label: '35–44', min: 35, max: 44 },
  { label: '45+', min: 45, max: 200 },
];

/**
 * Age filter: only people who show their age and fall inside the range. People who
 * hid their age are left out, so the filter never reveals how old they are.
 */
function inAgeRange(p: Profile, range: AgeRange) {
  if (p.show_age === false || !p.birth_year) return false;
  const age = new Date().getFullYear() - p.birth_year;
  return age >= range.min && age <= range.max;
}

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
  const { credits, openSheet, hasPass } = useCredits();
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
  // Age filter: an Owl Plus feature. Saved on the phone; only applied while Owl Plus is active.
  const [ageLabel, setAgeLabel] = useState<string | null>(null);
  const [ageOpen, setAgeOpen] = useState(false);
  const [plusInfoOpen, setPlusInfoOpen] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(AGE_KEY)
      .then((v) => {
        if (v && AGE_RANGES.some((r) => r.label === v)) setAgeLabel(v);
      })
      .catch(() => {});
  }, []);
  const ageRange = hasPass ? (AGE_RANGES.find((r) => r.label === ageLabel) ?? null) : null;
  const changeAge = (label: string | null) => {
    setAgeLabel(label);
    setIndex(0);
    setAgeOpen(false);
    if (label) AsyncStorage.setItem(AGE_KEY, label).catch(() => {});
    else AsyncStorage.removeItem(AGE_KEY).catch(() => {});
  };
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

  const shown = useMemo(() => {
    const list = arrange(people, langFilter, me?.languages ?? []);
    return ageRange ? list.filter((p) => inAgeRange(p, ageRange)) : list;
  }, [people, langFilter, me?.languages, ageRange]);
  const filtering = langFilter.length > 0 || !!ageRange;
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
              borderRadius: 999, backgroundColor: langFilter.length ? colors.accent : colors.fill, maxWidth: '55%',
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
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={hasPass ? `Age filter: ${ageRange ? ageRange.label : 'any age'}` : 'Age filter, an Owl Plus feature'}
            onPress={() => (hasPass ? setAgeOpen(true) : setPlusInfoOpen(true))}
            feedback="select"
            scaleTo={0.96}
            style={{
              flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12,
              borderRadius: 999, backgroundColor: ageRange ? colors.accent : colors.fill,
            }}
          >
            {hasPass ? null : <OwlPlusMark size={18} />}
            <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 14, color: ageRange ? colors.onAccent : colors.text }}>
              {ageRange ? ageRange.label : 'Age'}
            </Text>
            <Icon name="chevronDown" size={16} color={ageRange ? colors.onAccent : colors.muted} />
          </PressableScale>
          {filtering ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear filters"
              hitSlop={8}
              onPress={() => {
                changeFilter([]);
                if (ageLabel) changeAge(null);
              }}
            >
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
      <BottomSheet visible={ageOpen} onClose={() => setAgeOpen(false)}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <OwlPlusMark size={24} />
          <T variant="title" style={{ fontSize: 20, flex: 1 }}>Age</T>
        </View>
        <T variant="small" muted>Only people who show their age on their profile are included.</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip label="Any age" selected={!ageLabel} onPress={() => changeAge(null)} />
          {AGE_RANGES.map((r) => (
            <Chip key={r.label} label={r.label} selected={ageLabel === r.label} onPress={() => changeAge(r.label)} />
          ))}
        </View>
      </BottomSheet>
      <BottomSheet visible={plusInfoOpen} onClose={() => setPlusInfoOpen(false)}>
        <View style={{ alignItems: 'center', gap: 10 }}>
          <OwlPlusMark size={44} />
          <T variant="title" style={{ fontSize: 20, textAlign: 'center' }}>Filter by age with Owl Plus</T>
          <T muted style={{ textAlign: 'center' }}>
            Owl Plus also gives you unlimited call minutes and no ads. Invite 3 friends to get 3 days free.
          </T>
        </View>
        <Button
          title="Invite friends"
          onPress={() => {
            setPlusInfoOpen(false);
            router.push('/invite');
          }}
        />
        <Button title="Not now" kind="secondary" onPress={() => setPlusInfoOpen(false)} />
      </BottomSheet>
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
        ) : !current && filtering && people.length > shown.length ? (
          // The filters hide everyone left: offer the way back instead of a dead end.
          <Empty
            title="No one else matches your filters right now"
            body={`${people.length - shown.length} more ${people.length - shown.length === 1 ? 'person is' : 'people are'} open to calls.`}
            action={
              <Button
                title="Show everyone"
                kind="secondary"
                onPress={() => {
                  changeFilter([]);
                  if (ageLabel) changeAge(null);
                }}
              />
            }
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

/** A simple sheet that slides up from the bottom, for short choices. */
function BottomSheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} />
      <SafeAreaView edges={['bottom']} style={{ backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
        <View style={{ padding: 20, gap: 14 }}>{children}</View>
      </SafeAreaView>
    </Modal>
  );
}
