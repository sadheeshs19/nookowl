import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, Animated, Easing, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PersonCardSkeleton } from '../../components/Skeleton';
import { useTabBarSpace } from '../../components/GlassTabBar';
import { Icon } from '../../components/icons';
import { GenderAge } from '../../components/GenderAge';
import { NooksPlusLabel } from '../../components/NooksPlus';
import { PresenceLine } from '../../components/PresenceLine';
import { activeLabel } from '../../lib/format';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { countryLabel } from '../../lib/countries';
import { ProfileCover } from '../../components/ProfileCover';
import { Avatar, Button, Empty, Segmented, T, PressableScale } from '../../components/ui';
import { applyFilter, describeFilter, FilterSheet, NO_FILTER, usePeopleFilter } from '../../components/PeopleFilters';
import { CallRequestsList, useCallRequests } from '../../components/CallRequestsList';
import { getOrStartConversation, getPeopleOpenToCalls, passPerson, PEOPLE_PAGE, restorePassedPeople, sendCallRequest } from '../../lib/api';
import { CreditsPill } from '../../components/CreditsSheet';
import { useAuth } from '../../lib/auth';
import { useCredits } from '../../lib/credits';
import type { Profile } from '../../lib/types';
import { dark as darkColors, fonts } from '../../theme/colors';
import { DarkTheme, useTheme } from '../../theme/ThemeProvider';
import { haptic } from '../../lib/haptics';

const SWIPE_AT = 110;
// Coming back to the tab keeps your place in the deck; it's only reloaded after this long.
const STALE_MS = 10 * 60 * 1000;
// Fetch the next page when this few cards are left.
const MORE_AT = 5;

type Section = 'discover' | 'requests';

export default function People() {
  const { colors } = useTheme();
  const cardColors = darkColors; // the People card is always dark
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
  // The deck: swiped people leave it, so the top card is always shown[0].
  const [people, setPeople] = useState<Profile[]>([]);
  // Everyone swiped in this visit (pass or talk), so a reload never brings them back
  // even before the server has saved the swipe. The server keeps them out for 3 days.
  const swiped = useRef(new Map<string, 'pass' | 'talk'>());
  const loadedAt = useRef(0);
  const deckSize = useRef(0);
  const hasMore = useRef(false);
  const loadingMore = useRef(false);
  // Filters for Discover (language, gender, and age for Nooks Plus), remembered between visits.
  const { filter, saved, change: saveFilter } = usePeopleFilter(hasPlus);
  const [filterOpen, setFilterOpen] = useState(false);
  const changeFilter = (f: typeof saved) => {
    saveFilter(f);
  };
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [x] = useState(() => new Animated.Value(0));
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Loads the first page of people I haven't swiped. Returns how many are in the deck, or null on error. */
  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const page = await getPeopleOpenToCalls();
      const fresh = page.filter((p) => !swiped.current.has(p.id));
      hasMore.current = page.length >= PEOPLE_PAGE;
      loadedAt.current = Date.now();
      deckSize.current = fresh.length;
      setPeople(fresh);
      return fresh.length;
    } catch (e) {
      if (!quiet) Alert.alert('Could not load people', e instanceof Error ? e.message : '');
      return null;
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    deckSize.current = people.length;
  }, [people.length]);

  // First visit loads the deck. Coming back keeps your place; the deck is only refreshed
  // (quietly) when it ran out or is getting old, and swiped people never come back.
  useFocusEffect(
    useCallback(() => {
      if (!loadedAt.current) load();
      else if (deckSize.current === 0 || Date.now() - loadedAt.current > STALE_MS) load(true);
    }, [load]),
  );

  const shown = useMemo(() => applyFilter(people, filter, me?.languages ?? []), [people, filter, me?.languages]);
  const summary = describeFilter(filter);
  const filtering = !!summary;
  const current = shown[0];
  const next = shown[1];

  // More than one page of people: fetch the next page before the deck runs low.
  useEffect(() => {
    if (loading || !hasMore.current || loadingMore.current || shown.length > MORE_AT) return;
    loadingMore.current = true;
    getPeopleOpenToCalls([...people.map((p) => p.id), ...swiped.current.keys()])
      .then((page) => {
        hasMore.current = page.length >= PEOPLE_PAGE;
        setPeople((prev) => {
          const have = new Set(prev.map((p) => p.id));
          return [...prev, ...page.filter((p) => !have.has(p.id) && !swiped.current.has(p.id))];
        });
      })
      .catch(() => {
        hasMore.current = false;
      })
      .finally(() => {
        loadingMore.current = false;
      });
  }, [loading, people, shown.length]);

  const showToast = (text: string) => {
    setToast(text);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  };

  const advance = useCallback(
    (dir: 1 | -1) => {
      const person = shown[0];
      // A second tap while the card is still flying away does nothing.
      if (person && swiped.current.has(person.id)) return;
      // Out of call minutes: you can't swipe right. The card springs back (so you don't lose this person)
      // and the minutes sheet opens. Nooks Plus has unlimited calls, so it's never blocked.
      if (dir === 1 && person && !hasPlus && credits && credits.total_seconds < 60) {
        haptic.warn();
        Animated.spring(x, { toValue: 0, useNativeDriver: true, bounciness: 10 }).start();
        openSheet('You’ve used up your call time for now. Watch a short ad to get more minutes, then try again.');
        return;
      }
      haptic.swipe();
      if (person) swiped.current.set(person.id, dir === 1 ? 'talk' : 'pass');
      Animated.spring(x, { toValue: dir * 560, useNativeDriver: true, speed: 18, bounciness: 0, restDisplacementThreshold: 20, restSpeedThreshold: 20 }).start(() => {
        x.setValue(0);
        if (person) setPeople((prev) => prev.filter((p) => p.id !== person.id));
      });
      // Remember the pass on the server so they stay out of the deck for 3 days.
      // (A call request is remembered by the server itself.)
      if (dir === -1 && person) passPerson(person.id).catch(() => {});
      if (dir === 1 && person) {
        sendCallRequest(person.id)
          .then(() => {
            haptic.success();
            // Explain what happens next only the first time; after that the little buzz is enough.
            AsyncStorage.getItem(TALK_TIP_KEY)
              .then((seen) => {
                if (seen) return;
                showToast(`Asked ${person.username} to talk. We’ll ring you if they say yes.`);
                AsyncStorage.setItem(TALK_TIP_KEY, '1').catch(() => {});
              })
              .catch(() => {});
          })
          .catch((e) => {
            haptic.warn();
            showToast(e instanceof Error ? e.message : 'Could not send the request.');
          });
      }
    },
    [credits, hasPlus, openSheet, shown, x],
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

  // Refresh shows only people you haven't swiped yet.
  const refresh = async () => {
    const n = await load();
    if (n === 0) showToast('No one new yet. Check back a little later.');
  };

  // Out of cards: bring back the people you passed (not the ones you asked to talk).
  const seePassed = async () => {
    try {
      await restorePassedPeople();
      for (const [id, kind] of swiped.current) if (kind === 'pass') swiped.current.delete(id);
      const n = await load();
      if (n === 0) showToast('No one to bring back right now.');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not bring them back.');
    }
  };

  // Strangers connect by calling. Messaging first is a Nooks Plus perk; everyone else sees the offer.
  const chat = async () => {
    if (!current) return;
    if (!hasPlus) {
      router.push({ pathname: '/owl-plus', params: { from: 'people_chat' } });
      return;
    }
    try {
      const conv = await getOrStartConversation(current.id);
      router.push({ pathname: '/chat/[id]', params: { id: conv.id } });
    } catch (e) {
      Alert.alert('Could not start a chat', e instanceof Error ? e.message : '');
    }
  };

  // What I have in common with the person on top: up to 2 interests and a language (English is a given, so skipped).
  const shared = (() => {
    if (!current || !me) return null;
    const lower = (a: string[] | null | undefined) => new Set((a ?? []).map((v) => v.toLowerCase()));
    const myInterests = lower([...(me.interests ?? []), ...(me.hashtags ?? [])]);
    const myLangs = lower(me.languages);
    const theirs = Array.from(new Set([...(current.hashtags ?? []), ...current.interests]));
    const likes = theirs.filter((i) => myInterests.has(i.toLowerCase())).slice(0, 2);
    const speaks = current.languages.filter((l) => l.toLowerCase() !== 'english' && myLangs.has(l.toLowerCase())).slice(0, 1);
    const parts = [likes.length ? `You both like ${likes.join(' & ')}` : null, speaks.length ? `Both speak ${speaks[0]}` : null];
    return parts.filter(Boolean).join(' · ') || null;
  })();
  const rotate = x.interpolate({ inputRange: [-300, 0, 300], outputRange: ['-16deg', '0deg', '16deg'] });
  const reqOpacity = x.interpolate({ inputRange: [0, SWIPE_AT], outputRange: [0, 1], extrapolate: 'clamp' });
  const passOpacity = x.interpolate({ inputRange: [-SWIPE_AT, 0], outputRange: [1, 0], extrapolate: 'clamp' });
  const talkTint = x.interpolate({ inputRange: [0, SWIPE_AT], outputRange: [0, 0.16], extrapolate: 'clamp' });
  const passTint = x.interpolate({ inputRange: [-SWIPE_AT, 0], outputRange: [0.14, 0], extrapolate: 'clamp' });
  const talkScale = x.interpolate({ inputRange: [0, SWIPE_AT * 1.5], outputRange: [0.8, 1.2], extrapolate: 'clamp' });
  const passScale = x.interpolate({ inputRange: [-SWIPE_AT * 1.5, 0], outputRange: [1.2, 0.8], extrapolate: 'clamp' });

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
              borderRadius: 999, backgroundColor: filtering ? colors.accent : colors.fill, maxWidth: '75%',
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
              <T variant="small" style={{ color: colors.accentText }}>Clear</T>
            </Pressable>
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
          router.push({ pathname: '/owl-plus', params: { from: 'people_filter' } });
        }}
        myLanguages={me?.languages ?? []}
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
            title="Come back later to swipe more"
            body="You’ve seen everyone for now. New people turn on calls all the time."
            action={
              <View style={{ alignItems: 'center', gap: 4 }}>
                <Button title="Refresh" kind="secondary" onPress={refresh} />
                <Button title="See people you passed" kind="ghost" onPress={seePassed} />
              </View>
            }
          />
        ) : (
          <>
            {/* The card is always dark, also in light mode (DarkTheme gives everything inside it the dark colours). */}
            <DarkTheme>
              {next ? (
                <View
                  style={{
                    position: 'absolute', left: 12, right: 12, top: 14, bottom: 0,
                    borderRadius: 28, backgroundColor: cardColors.card,
                    opacity: 0.7, overflow: 'hidden', alignItems: 'center',
                  }}
                >
                  {/* Same layout as the card on top (cover, photo in the centre), so the next card doesn't jump. */}
                  <View style={{ alignSelf: 'stretch', height: 110, backgroundColor: cardColors.surface }}>
                    <ProfileCover path={next.cover_path} seed={next.id} plus={next.is_plus} />
                  </View>
                  <View style={{ marginTop: -58, padding: 4, borderRadius: 50, backgroundColor: cardColors.card }}>
                    <Avatar name={next.username} path={next.avatar_path} size={84} />
                  </View>
                </View>
              ) : null}
              <Animated.View
                {...pan.panHandlers}
                accessible
                accessibilityLabel={`Profile of ${current.username}`}
                accessibilityActions={[{ name: 'activate', label: 'Ask to talk' }]}
                style={{
                  position: 'absolute', left: 0, right: 0, top: 0, bottom: 14,
                  borderRadius: 28, backgroundColor: cardColors.card,
                  padding: 22, paddingTop: 0, gap: 16, overflow: 'hidden',
                  shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 3,
                  transform: [{ translateX: x }, { rotate }],
                }}
              >
                {/* Cover strip, then the photo in the centre overlapping it. */}
                <View style={{ marginHorizontal: -22, height: 110, backgroundColor: cardColors.surface }}>
                  <ProfileCover path={current.cover_path} seed={current.id} plus={current.is_plus} />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`View ${current.username}’s full profile`}
                  onPress={() => router.push({ pathname: '/user/[id]', params: { id: current.id } })}
                  style={{ alignItems: 'center', gap: 8, marginTop: -58 }}
                >
                  {/* Online right now: a soft green glow pulses around the photo. */}
                  <OnlineGlow online={activeLabel(current.last_seen_at)?.text === 'Online'}>
                    <View style={{ padding: 4, borderRadius: 50, backgroundColor: cardColors.card }}>
                      <Avatar name={current.username} path={current.avatar_path} size={84} />
                    </View>
                  </OnlineGlow>
                  <View style={{ alignItems: 'center', gap: 3, maxWidth: '100%' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '100%' }}>
                      <T variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>{current.username}</T>
                      <GenderAge gender={current.gender} age={current.age} size="large" />
                    </View>
                    {/* Nooks Plus members: a small hologram "Nooks+" under the name (not on the photo here). */}
                    {current.is_plus ? <NooksPlusLabel /> : null}
                    {current.city || countryLabel(current.country) ? (
                      <T variant="small" muted numberOfLines={1} style={{ textAlign: 'center' }}>{[countryLabel(current.country), current.city].filter(Boolean).join(' · ')}</T>
                    ) : null}
                    {/* The languages they speak, right after where they are. */}
                    {current.languages.length ? (
                      <T variant="small" muted numberOfLines={1} style={{ textAlign: 'center' }}>Speaks {current.languages.slice(0, 4).join(', ')}</T>
                    ) : null}
                    <PresenceLine person={current} center />
                    {/* What you have in common: a reason to say hello. */}
                    {shared ? (
                      <T variant="small" numberOfLines={1} style={{ textAlign: 'center', marginTop: 2, color: cardColors.accentText, fontFamily: fonts.bodySemi }}>
                        ✨ {shared}
                      </T>
                    ) : null}
                  </View>
                </Pressable>
                {/* Interests: their hashtags (or, if they haven't picked any, their interests), on a soft panel. */}
                {(() => {
                  const tags = current.hashtags?.length ? current.hashtags : current.interests;
                  return (
                    <View style={{ gap: 4, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 14, backgroundColor: cardColors.noticeBg }}>
                      <T variant="small" style={{ color: cardColors.noticeFg }}>Interests</T>
                      {tags.length ? (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 2 }}>
                          {tags.slice(0, 6).map((t) => (
                            <Text key={t} style={{ fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20, color: cardColors.text }}>
                              #{t.replace(/\s+/g, '')}
                            </Text>
                          ))}
                        </View>
                      ) : (
                        <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20, color: cardColors.text }}>Happy to just chat 🙂</Text>
                      )}
                    </View>
                  );
                })()}
                {current.bio ? (
                  <View style={cardSection}>
                    <T numberOfLines={2}>{current.bio}</T>
                  </View>
                ) : null}
                {/* Swiping right warms the card yellow, left greys it; the stamps grow as you drag. */}
                <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: cardColors.call, opacity: talkTint }]} />
                <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: cardColors.muted, opacity: passTint }]} />
                <Animated.Text style={[stamp, { left: 20, color: cardColors.online, borderColor: cardColors.online, opacity: reqOpacity, transform: [{ rotate: '-12deg' }, { scale: talkScale }] }]}>
                  TALK
                </Animated.Text>
                <Animated.Text style={[stamp, { right: 20, color: cardColors.muted, borderColor: cardColors.muted, opacity: passOpacity, transform: [{ rotate: '12deg' }, { scale: passScale }] }]}>
                  PASS
                </Animated.Text>
              </Animated.View>
            </DarkTheme>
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
          <RoundButton label="Talk" icon="talk" big onPress={() => advance(1)} />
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

function RoundButton({ label, icon, onPress, big, tint }: { label: string; icon: 'close' | 'phone' | 'message' | 'talk'; onPress: () => void; big?: boolean; tint?: string }) {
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

/** Each part of a People card under the name. */
const cardSection = { gap: 8 };

/** Set once the "we'll ring you" tip has been shown after the first Talk request. */
const TALK_TIP_KEY = 'tip.talkSent';

/** A soft green glow that pulses behind the photo when they're online now (still when Reduce Motion is on). */
function OnlineGlow({ online, children }: { online: boolean; children: ReactNode }) {
  const { colors } = useTheme();
  const still = useReduceMotion();
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!online || still) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      pulse.setValue(0);
    };
  }, [online, still, pulse]);
  if (!online) return <>{children}</>;
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute', width: 108, height: 108, borderRadius: 54, borderWidth: 3, borderColor: colors.online,
          opacity: still ? 0.6 : pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
          transform: [{ scale: still ? 1 : pulse.interpolate({ inputRange: [0, 1], outputRange: [0.98, 1.22] }) }],
        }}
      />
      <View style={{ position: 'absolute', width: 108, height: 108, borderRadius: 54, borderWidth: 2, borderColor: colors.online }} />
      {children}
    </View>
  );
}
