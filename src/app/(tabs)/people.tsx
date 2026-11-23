import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Image, PanResponder, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PersonCardSkeleton } from '../../components/Skeleton';
import { useTabBarSpace } from '../../components/GlassTabBar';
import { Icon } from '../../components/icons';
import { GenderAge } from '../../components/GenderAge';
import { PresenceLine } from '../../components/PresenceLine';
import { countryLabel } from '../../lib/countries';
import { NightCover } from '../../components/NightCover';
import { profileImageUrl } from '../../lib/images';
import { Avatar, Button, Empty, Segmented, T, PressableScale } from '../../components/ui';
import { applyFilter, describeFilter, FilterSheet, NO_FILTER, usePeopleFilter } from '../../components/PeopleFilters';
import { CallRequestsList, useCallRequests } from '../../components/CallRequestsList';
import { getOrStartConversation, getPeopleOpenToCalls, sendCallRequest } from '../../lib/api';
import { CreditsPill } from '../../components/CreditsSheet';
import { useAuth } from '../../lib/auth';
import { useCredits } from '../../lib/credits';
import type { Profile } from '../../lib/types';
import { fonts } from '../../theme/colors';
import { useTheme } from '../../theme/ThemeProvider';
import { haptic } from '../../lib/haptics';

const SWIPE_AT = 110;

type Section = 'discover' | 'requests';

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
  const { credits, openSheet, hasPlus } = useCredits();
  const [people, setPeople] = useState<Profile[]>([]);
  const [index, setIndex] = useState(0);
  // Filters for Discover (language, gender, and age for Nooks Plus), remembered between visits.
  const { filter, saved, change: saveFilter } = usePeopleFilter(hasPlus);
  const [filterOpen, setFilterOpen] = useState(false);
  const changeFilter = (f: typeof saved) => {
    saveFilter(f);
    setIndex(0);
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

  const shown = useMemo(() => applyFilter(people, filter, me?.languages ?? []), [people, filter, me?.languages]);
  const summary = describeFilter(filter);
  const filtering = !!summary;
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

  // Strangers connect by calling. Messaging first is a Nooks Plus perk; everyone else sees the offer.
  const chat = async () => {
    if (!current) return;
    if (!hasPlus) {
      router.push('/owl-plus');
      return;
    }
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
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={filtering ? `Filters: ${summary}` : 'Filters'}
            accessibilityHint="Choose language, gender and age"
            onPress={() => setFilterOpen(true)}
            feedback="select"
            scaleTo={0.96}
            style={{
              flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12,
              borderRadius: 999, backgroundColor: filtering ? colors.accent : colors.fill, maxWidth: '80%',
            }}
          >
            <Icon name="filter" size={16} color={filtering ? colors.onAccent : colors.text} />
            <Text
              numberOfLines={1}
              style={{ fontFamily: fonts.bodyMedium, fontSize: 14, color: filtering ? colors.onAccent : colors.text, flexShrink: 1 }}
            >
              {filtering ? summary : 'Filters'}
            </Text>
            <Icon name="chevronDown" size={16} color={filtering ? colors.onAccent : colors.muted} />
          </PressableScale>
          {filtering ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear filters" hitSlop={8} onPress={() => changeFilter(NO_FILTER)}>
              <T variant="small" style={{ color: colors.accent }}>Clear</T>
            </Pressable>
          ) : null}
          {!me?.open_to_calls ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="You’re hidden from People"
              accessibilityHint="Opens Profile, where you can turn on Open to calls"
              onPress={() => router.navigate('/(tabs)/profile')}
              feedback="select"
              scaleTo={0.96}
              style={{
                marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36,
                paddingHorizontal: 12, borderRadius: 999, backgroundColor: colors.noticeBg,
              }}
            >
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.muted }} />
              <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.noticeFg }}>You’re hidden</Text>
            </PressableScale>
          ) : null}
        </View>
      ) : null}
      <FilterSheet
        visible={filterOpen}
        value={hasPlus ? saved : filter}
        onChange={changeFilter}
        onClose={() => setFilterOpen(false)}
        hasPass={hasPlus}
        onGetPlus={() => {
          setFilterOpen(false);
          router.push('/owl-plus');
        }}
        myLanguages={me?.languages ?? []}
        matches={shown.length}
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
                onPress={() => changeFilter(NO_FILTER)}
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
                  opacity: 0.7, paddingLeft: 26, paddingTop: 84,
                }}
              >
                <Avatar name={next.username} path={next.avatar_path} size={68} />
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
                padding: 22, paddingTop: 0, gap: 16, overflow: 'hidden',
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
              {/* Cover photo, then who they are (small) and what they want to talk about (big). */}
              <View style={{ marginHorizontal: -22, height: 110, backgroundColor: colors.surface }}>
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
                style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: -50 }}
              >
                <View style={{ padding: 4, borderRadius: 40, backgroundColor: colors.card }}>
                  <Avatar name={current.username} path={current.avatar_path} size={68} />
                </View>
                <View style={{ flex: 1, gap: 3, marginTop: 52 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <T variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>{current.username}</T>
                    <GenderAge gender={current.gender} age={current.age} size="large" />
                  </View>
                  {current.city || countryLabel(current.country) ? (
                    <T variant="small" muted numberOfLines={1}>{[countryLabel(current.country), current.city].filter(Boolean).join(' · ')}</T>
                  ) : null}
                  <PresenceLine person={current} />
                </View>
              </Pressable>
              {current.talk_about ? (
                <View style={{ gap: 6 }}>
                  <T variant="small" muted>Wants to talk about</T>
                  <Text style={{ fontFamily: fonts.displaySemi, fontSize: 26, lineHeight: 32, color: colors.text }}>“{current.talk_about}”</Text>
                </View>
              ) : null}
              {current.bio ? <T>{current.bio}</T> : null}
              {current.interests.length || current.languages.length ? (
                <View style={{ gap: 8 }}>
                  <T variant="small" muted>Into</T>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {current.interests.slice(0, 6).map((tag) => (
                      <View key={tag} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.noticeBg }}>
                        <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.noticeFg }}>{tag}</Text>
                      </View>
                    ))}
                    {current.languages.slice(0, 3).map((tag) => (
                      <View key={tag} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.surface }}>
                        <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.text }}>{tag}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}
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
          {/* Same order as the swipe: pass on the left, call request on the right. */}
          <RoundButton label="Pass" icon="close" onPress={() => advance(-1)} />
          {current.allow_card_chats !== false ? <RoundButton label="Chat" icon="message" onPress={chat} /> : null}
          <RoundButton label="Call request" icon="phone" big onPress={() => advance(1)} />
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
          backgroundColor: big ? colors.call : colors.card,
          shadowColor: big ? colors.call : '#000', shadowOpacity: big ? 0.35 : 0.08, shadowRadius: big ? 14 : 10,
          shadowOffset: { width: 0, height: 6 }, elevation: big ? 6 : 2,
        }}
      >
        <Icon name={icon} size={big ? 28 : 24} color={big ? colors.onCall : tint ?? colors.text} />
      </PressableScale>
      <T variant="small" muted>{label}</T>
    </View>
  );
}

