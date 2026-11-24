import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Animated, Alert, Pressable, RefreshControl, ScrollView, Text, TextInput, View, Platform } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurTargetView } from 'expo-blur';
import { TopicSkeletons } from '../../components/Skeleton';
import { useCollapsingTitle } from '../../components/LargeTitle';
import { OwlPull } from '../../components/OwlPull';
import { NestLogo } from '../../components/NestLogo';
import { GlassTopBackground, useTabBarSpace } from '../../components/GlassTabBar';
import { Icon } from '../../components/icons';
import { TopicCard } from '../../components/TopicCard';
import { NoteSheet } from '../../components/NoteSheet';
import { Button, Empty, T } from '../../components/ui';
import { getFeed, getTrendingTags, setLiked } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { FeedTopic } from '../../lib/types';
import { cardEdge, fonts } from '../../theme/colors';
import { useTheme } from '../../theme/ThemeProvider';

const DEFAULT_TAGS = ['LanguageExchange', 'CantSleep', 'Cricket', 'Careers', 'Running', 'JustChat'];

export default function Topics() {
  const { colors } = useTheme();
  const { scrollY, onScroll } = useCollapsingTitle();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace(20);
  // Height of the logo bar; the list scrolls underneath it.
  const barHeight = insets.top + 52;

  // What the glass logo bar blurs on Android.
  const blurTarget = useRef<ComponentRef<typeof View>>(null);
  const { session } = useAuth();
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
      const rows = await getFeed(q);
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

  // The topic someone is writing a private note about (Inbox → Notes for the author).
  const [noteFor, setNoteFor] = useState<FeedTopic | null>(null);

  const q = query.trim().replace(/^#/, '');

  // Search stays out of the way until you ask for it (the magnifier in the top bar), so topics come first.
  const showSearch = searchOpen || !!query;

  const header = (
    <View style={{ gap: 12, paddingBottom: 6 }}>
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
            minHeight: 52, borderRadius: 16, backgroundColor: colors.card, ...cardEdge(colors),
            flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16,
          }}
        >
          <Icon name="plus" size={20} color={colors.accentText} />
          <Text style={{ flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.muted }}>What do you want to talk about?</Text>
        </Pressable>
      )}

      {/* Trending tags: one quiet row you can swipe, instead of a block of chips. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 6 }}>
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Search topics"
            onPress={() => setSearchOpen(true)}
            hitSlop={8}
            style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="search" size={22} color={colors.text} />
          </Pressable>
        </View>
      </View>
      <NoteSheet topic={noteFor} onClose={() => setNoteFor(null)} />
    </SafeAreaView>
  );
}
