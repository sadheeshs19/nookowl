import { BlurView } from 'expo-blur';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { fonts } from '../theme/colors';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GenderAge } from '../components/GenderAge';
import { Icon } from '../components/icons';
import { RowSkeletons } from '../components/Skeleton';
import { Avatar, Button, Empty, T } from '../components/ui';
import { useCredits } from '../lib/credits';
import { NooksPlusBadge } from '../components/NooksPlus';
import { listProfileVisitors, VISITORS_SEEN_KEY, type ProfileVisitor } from '../lib/api';
import { timeAgo } from '../lib/format';
import { useTheme } from '../theme/ThemeProvider';


/** People who looked at my profile in the last 30 days. */
export default function Visitors() {
  const { colors } = useTheme();
  const { hasPlus } = useCredits();
  const [list, setList] = useState<ProfileVisitor[]>([]);
  const [seenAt, setSeenAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setList(await listProfileVisitors());
    } catch {
      // Shown as an empty list; pull to refresh to try again.
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      // Remember the previous visit so this time's new visitors stay highlighted.
      AsyncStorage.getItem(VISITORS_SEEN_KEY)
        .then((v) => setSeenAt(v))
        .catch(() => {})
        .finally(() => AsyncStorage.setItem(VISITORS_SEEN_KEY, new Date().toISOString()).catch(() => {}));
      load();
    }, [load]),
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="back" color={colors.text} />
        </Pressable>
        <T variant="heading">Profile visitors</T>
      </View>
      <FlatList
        data={list}
        keyExtractor={(v, i) => v.viewer_id ?? `hidden-${i}`}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.accent}
            colors={[colors.accent]}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 8 }}>
            <T variant="small" muted>
              People who looked at your profile in the last 30 days. You show up on other people’s lists when you open their
              profile, unless you’re in Incognito.
            </T>
            {!hasPlus && list.length ? (
              <View style={{ gap: 10, padding: 16, borderRadius: 18, backgroundColor: colors.noticeBg }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <NooksPlusBadge size={24} />
                  <T variant="label" style={{ flex: 1, color: colors.noticeFg }}>
                    {list.length === 1 ? 'Someone looked at your profile' : `${list.length} people looked at your profile`}
                  </T>
                </View>
                <T variant="small" style={{ color: colors.noticeFg }}>
                  See who they are with Nooks Plus.
                </T>
                <Button title="See who visited" onPress={() => router.push({ pathname: '/owl-plus', params: { from: 'visitors' } })} />
              </View>
            ) : null}
          </View>
        }
        contentContainerStyle={{ padding: 20, paddingTop: 4, gap: 8 }}
        renderItem={({ item, index }) => {
          const isNew = !seenAt || item.visited_at > seenAt;
          if (!item.viewer_id) {
            // Without Nooks Plus: when, but not who.
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Someone visited ${timeAgo(item.visited_at)}. Get Nooks Plus to see who.`}
                onPress={() => router.push({ pathname: '/owl-plus', params: { from: 'visitors' } })}
                style={{
                  flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16,
                  backgroundColor: isNew ? colors.noticeBg : colors.card, borderWidth: 0.5, borderColor: colors.border,
                }}
              >
                {/* A blurred stand-in for who it was (not their real photo or name, which free accounts don't get). */}
                <BlurredVisitor seed={index} />
                <View style={{ flex: 1, gap: 6 }}>
                  <Text
                    accessibilityElementsHidden
                    importantForAccessibility="no"
                    style={{
                      fontFamily: fonts.bodySemi, fontSize: 15, color: 'transparent', alignSelf: 'flex-start',
                      textShadowColor: colors.text, textShadowRadius: 9, textShadowOffset: { width: 0, height: 0 },
                    }}
                  >
                    {FAKE_NAMES[index % FAKE_NAMES.length]}
                  </Text>
                  <T variant="small" muted>Visited {timeAgo(item.visited_at)}</T>
                </View>
                <NooksPlusBadge size={20} />
              </Pressable>
            );
          }
          const viewerId = item.viewer_id;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.username}${isNew ? ', new' : ''}, visited ${timeAgo(item.visited_at)}`}
              onPress={() => router.push({ pathname: '/user/[id]', params: { id: viewerId } })}
              style={({ pressed }) => ({
                flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16,
                backgroundColor: isNew ? colors.noticeBg : colors.card, borderWidth: 0.5, borderColor: colors.border,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Avatar name={item.username} path={item.avatar_path} size={44} />
              <View style={{ flex: 1, gap: 3 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <T variant="label">{item.username}</T>
                  <GenderAge gender={item.gender} />
                </View>
                <T variant="small" muted>Visited {timeAgo(item.visited_at)}</T>
              </View>
              {isNew ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accent }} accessibilityElementsHidden /> : null}
              <Icon name="chevronRight" size={18} color={colors.muted} />
            </Pressable>
          );
        }}
        ListEmptyComponent={
          loading ? (
            <RowSkeletons count={4} inset={0} />
          ) : (
            <Empty
              title="No visitors yet"
              body="Post a topic or turn on “Open to calls” so more people find your profile."
              action={<Button kind="secondary" title="Post a topic" onPress={() => router.push('/topic/new')} />}
            />
          )
        }
      />
    </SafeAreaView>
  );
}

// Made-up names, only ever shown blurred, so a locked row looks like a real person is behind it.
const FAKE_NAMES = ['maya.talks', 'leo_night', 'sofia.reads', 'arjun.k', 'emma.chats', 'noah_owl'];
const BLOBS = ['#7C9CC4', '#C48A7C', '#8FB08A', '#B89AC9', '#D2B26A', '#7FB3B5'];

/** A soft, blurred "photo" for a locked visitor: a coloured circle with a head-and-shoulders shape, heavily blurred. */
function BlurredVisitor({ seed }: { seed: number }) {
  const bg = BLOBS[seed % BLOBS.length];
  return (
    <View style={{ width: 44, height: 44, borderRadius: 22, overflow: 'hidden', backgroundColor: bg }}>
      <View style={{ position: 'absolute', left: 14, top: 8, width: 16, height: 16, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.75)' }} />
      <View style={{ position: 'absolute', left: 6, top: 27, width: 32, height: 24, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.75)' }} />
      <BlurView intensity={28} tint="default" style={StyleSheet.absoluteFill} />
    </View>
  );
}
