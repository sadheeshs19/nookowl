import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActionSheetIOS, Animated, Alert, Pressable, RefreshControl, ScrollView, Text, TextInput, View, Platform } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurTargetView } from 'expo-blur';
import { TopicSkeletons } from '../../components/Skeleton';
import { useCollapsingTitle } from '../../components/LargeTitle';
import { OwlPull } from '../../components/OwlPull';
import { NestLogo } from '../../components/NestLogo';
import { BookShelfStrip } from '../../components/BookShelfStrip';
import { GlassTopBackground, useTabBarSpace } from '../../components/GlassTabBar';
import { Icon } from '../../components/icons';
import { TopicCard } from '../../components/TopicCard';
import { NoteSheet } from '../../components/NoteSheet';
import { FirstVisitCard } from '../../components/FirstVisitCard';
import { Avatar, Button, Empty, T } from '../../components/ui';
import { block, getFeed, getTrendingTags, report, setLiked } from '../../lib/api';
import { applyFeedPrefs, markInterested, markNotInterested } from '../../lib/feedPrefs';
import { useAuth } from '../../lib/auth';
import type { FeedTopic } from '../../lib/types';
import { cardEdge, fonts } from '../../theme/colors';
import { useTheme } from '../../theme/ThemeProvider';

const DEFAULT_TAGS = ['LanguageExchange', 'CantSleep', 'Cricket', 'Careers', 'Running', 'JustChat'];

export default function Topics() {
  const { colors, isDark } = useTheme();
  const { scrollY, onScroll } = useCollapsingTitle();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace(20);
  // Height of the logo bar; the list scrolls underneath it.
  const barHeight = insets.top + 52;

  // What the glass logo bar blurs on Android.
  const blurTarget = useRef<ComponentRef<typeof View>>(null);
  const { session, profile } = useAuth();
  const me = session?.user.id;
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [topics, setTopics] = useState<FeedTopic[]>([]);
  const [tags, setTags] = useState<string[]>(DEFAULT_TAGS);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(0);

  const load = useCallback(async (q: string) => {
    const ticket = ++latest.current;
    try {
      const rows = await applyFeedPrefs(await getFeed(q));
      if (ticket === latest.current) setTopics(rows);
    } catch (e) {
      if (ticket === latest.current) Alert.alert('Could not load topics', e instanceof Error ? e.message : '');
    } finally {
      if (ticket === latest.current) setLoading(false);
    }
  }, []);

  // Search as you type, with a short pause so we don't query on every key.
  useEffect(() => {
    const t = setTimeout(() => load(query), 250);
    return () => clearTimeout(t);
  }, [query, load]);

  useFocusEffect(
    useCallback(() => {
      load(query);
      getTrendingTags()
        .then((t) => setTags(t.length >= 3 ? t : DEFAULT_TAGS))
        .catch(() => {});
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load]),
  );

  const toggleLike = async (t: FeedTopic) => {
    const liked = !t.liked_by_me;
    setTopics((list) =>
      list.map((x) => (x.id === t.id ? { ...x, liked_by_me: liked, like_count: x.like_count + (liked ? 1 : -1) } : x)),
    );
    try {
      await setLiked(t.id, liked);
    } catch {
      load(query);
    }
  };

  // The ⋯ menu on someone else's topic card.
  const openMenu = (t: FeedTopic) => {
    const choose = (i: number) => {
      if (i === 0) {
        markInterested(t);
        Alert.alert('Got it', `You’ll see more topics like this one higher up.`);
      } else if (i === 1) {
        setTopics((list) => list.filter((x) => x.id !== t.id));
        markNotInterested(t);
      } else if (i === 2) {
        Alert.alert(`Block ${t.username}?`, 'They won’t be able to see you, call you or message you, and you won’t see their topics.', [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Block',
            style: 'destructive',
            onPress: () =>
              block(t.user_id)
                .then(() => setTopics((list) => list.filter((x) => x.user_id !== t.user_id)))
                .catch((e) => Alert.alert('Could not block', e instanceof Error ? e.message : '')),
          },
        ]);
      } else if (i === 3) {
        report({ topicId: t.id, userId: t.user_id }, 'Reported topic from feed')
          .then(() => Alert.alert('Thanks', 'Our team will review this.'))
          .catch(() => {});
      }
    };
    const labels = ['Interested', 'Not interested', `Block ${t.username}`, 'Report topic'];
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: [...labels, 'Cancel'], cancelButtonIndex: 4, destructiveButtonIndex: [2, 3] },
        choose,
      );
    } else {
      // Android alerts show at most three buttons, so Block and Report sit one step in.
      Alert.alert(
        'Topic options',
        undefined,
        [
          { text: 'Interested', onPress: () => choose(0) },
          { text: 'Not interested', onPress: () => choose(1) },
          {
            text: 'Block or report',
            onPress: () =>
              Alert.alert(
                t.username,
                undefined,
                [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Report topic', onPress: () => choose(3) },
                  { text: 'Block', style: 'destructive', onPress: () => choose(2) },
                ],
                { cancelable: true },
              ),
          },
        ],
        { cancelable: true },
      );
    }
  };

  // The topic someone is writing a private note about (Inbox → Notes for the author).
  const [noteFor, setNoteFor] = useState<FeedTopic | null>(null);

  const q = query.trim().replace(/^#/, '');

  // Search stays out of the way until you ask for it (the Search pill before the tags), so topics come first.
  const showSearch = searchOpen || !!query;

  const header = (
    <View style={{ gap: 12, paddingBottom: 6 }}>
      {/* A row of books from the owl's library, tucked under the logo bar. It scrolls away with the feed. */}
      <View pointerEvents="none" style={{ marginHorizontal: -20, marginTop: -20, marginBottom: 2 }}>
        <BookShelfStrip />
      </View>
      {/* Only for people who have just signed up: how a call happens, and one button to People. */}
      {!showSearch ? <FirstVisitCard /> : null}
      {showSearch ? (
        <View style={{ justifyContent: 'center' }}>
          <View style={{ position: 'absolute', left: 14, zIndex: 1 }} pointerEvents="none">
            <Icon name="search" size={20} color={colors.muted} />
          </View>
          <TextInput
            accessibilityLabel="Search topics"
            value={query}
            onChangeText={setQuery}
            placeholder="Search topics, tags, languages"
            placeholderTextColor={colors.muted}
            returnKeyType="search"
            autoCorrect={false}
            autoFocus={searchOpen && !query}
            style={{
              height: 46, borderRadius: 14, backgroundColor: colors.card, borderWidth: 0.5, borderColor: colors.border2,
              paddingLeft: 44, paddingRight: 44, fontFamily: fonts.body, fontSize: 16, color: colors.text,
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close search"
            onPress={() => {
              setQuery('');
              setSearchOpen(false);
            }}
            style={{ position: 'absolute', right: 2, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="close" size={18} color={colors.muted} />
          </Pressable>
        </View>
      ) : (
        // The one way in to posting: reads like the question, opens the composer.
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Post a topic"
          onPress={() => router.push('/topic/new')}
          style={{
            minHeight: 60, borderRadius: 20, backgroundColor: colors.card, ...cardEdge(colors),
            flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 10, paddingRight: 10,
          }}
        >
          <Avatar name={profile?.username} path={profile?.avatar_path} size={40} />
          <Text style={{ flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.muted }}>What do you want to talk about?</Text>
          <View
            style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.call, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="plus" size={20} color={colors.onCall} strokeWidth={2.4} />
          </View>
        </Pressable>
      )}

      {/* Trending tags: one quiet row you can swipe, instead of a block of chips. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 6 }}>
        {/* Search lives here, at the start of the tags, instead of in the top bar. */}
        {!showSearch ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Search topics"
            onPress={() => setSearchOpen(true)}
            style={{
              flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, paddingVertical: 6,
              borderRadius: 999, backgroundColor: isDark ? 'rgba(47,111,176,0.25)' : '#E3EDF8',
            }}
          >
            <Icon name="search" size={14} color={isDark ? '#9CC3EA' : '#2F6FB0'} strokeWidth={2.4} />
            <Text style={{ fontFamily: fonts.bodySemi, fontSize: 13, color: isDark ? '#9CC3EA' : '#2F6FB0' }}>Search</Text>
          </Pressable>
        ) : null}
        {tags.map((tag) => {
          const on = q.toLowerCase() === tag.toLowerCase();
          return (
            <Pressable
              key={tag}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => setQuery(on ? '' : tag)}
              style={{ paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, backgroundColor: on ? colors.chipOnBg : colors.fill }}
            >
              <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: on ? colors.chipOnFg : colors.muted }}>#{tag}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {q && !loading ? (
        <T variant="small" muted>
          {topics.length} {topics.length === 1 ? 'topic' : 'topics'} for “{q}”
        </T>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView edges={[]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <BlurTargetView ref={blurTarget} style={{ flex: 1 }}>
      <Animated.FlatList
        data={topics}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyExtractor={(t) => t.id}
        contentContainerStyle={{ padding: 20, paddingTop: barHeight + 20, gap: 12, paddingBottom: tabSpace }}
        scrollIndicatorInsets={{ top: barHeight - insets.top }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={header}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={Platform.OS === 'ios' ? 'transparent' : colors.accent}
            colors={[colors.accent]}
            progressViewOffset={barHeight}
            onRefresh={async () => {
              setRefreshing(true);
              await load(query);
              setRefreshing(false);
            }}
          />
        }
        renderItem={({ item }) => (
          <TopicCard
            topic={item}
            isMine={item.user_id === me}
            onLike={() => toggleLike(item)}
            onComments={() => router.push({ pathname: '/topic/[id]', params: { id: item.id } })}
            onNote={() => setNoteFor(item)}
            onMore={() => openMenu(item)}
            onOpenAuthor={() => router.push({ pathname: '/user/[id]', params: { id: item.user_id } })}
          />
        )}
        ListEmptyComponent={
          loading ? (
            <TopicSkeletons />
          ) : q ? (
            <Empty
              title={`Nobody’s talking about “${q}” right now`}
              body="Be the first. Post it as your topic and people who search for it will find you."
              action={
                <Button
                  title={`Post “${q}” as a topic`}
                  onPress={() => router.push({ pathname: '/topic/new', params: { prefill: q } })}
                />
              }
            />
          ) : (
            <Empty title="It’s quiet in here" body="Post the first topic and get the conversation going." />
          )
        }
      />
      </BlurTargetView>
      <OwlPull scrollY={scrollY} refreshing={refreshing} top={barHeight + 4} />

      {/* Logo bar: frosted glass behind the Nooks logo, reaching up behind the clock. Posts scroll under it, blurred. */}
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: barHeight,
          paddingHorizontal: 20,
          paddingTop: insets.top + 6,
          zIndex: 2,
        }}
      >
        <GlassTopBackground blurTarget={blurTarget} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <NestLogo color={colors.text} />
        </View>
      </View>
      <NoteSheet topic={noteFor} onClose={() => setNoteFor(null)} />
    </SafeAreaView>
  );
}
