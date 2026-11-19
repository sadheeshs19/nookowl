import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GenderAge } from '../components/GenderAge';
import { Icon } from '../components/icons';
import { RowSkeletons } from '../components/Skeleton';
import { Avatar, Button, Empty, T } from '../components/ui';
import { listProfileVisitors, VISITORS_SEEN_KEY, type ProfileVisitor } from '../lib/api';
import { timeAgo } from '../lib/format';
import { useTheme } from '../theme/ThemeProvider';


/** People who looked at my profile in the last 30 days. */
export default function Visitors() {
  const { colors } = useTheme();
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
        keyExtractor={(v) => v.viewer_id}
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
          <T variant="small" muted style={{ marginBottom: 8 }}>
            People who looked at your profile in the last 30 days. You show up on other people’s lists when you open their profile.
          </T>
        }
        contentContainerStyle={{ padding: 20, paddingTop: 4, gap: 8 }}
        renderItem={({ item }) => {
          const isNew = !seenAt || item.visited_at > seenAt;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.username}${isNew ? ', new' : ''}, visited ${timeAgo(item.visited_at)}`}
              onPress={() => router.push({ pathname: '/user/[id]', params: { id: item.viewer_id } })}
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
