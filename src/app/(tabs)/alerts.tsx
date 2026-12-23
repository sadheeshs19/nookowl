import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Animated, Pressable, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RowSkeletons } from '../../components/Skeleton';
import { CompactTitleBar, useCollapsingTitle } from '../../components/LargeTitle';
import { useTabBarSpace } from '../../components/GlassTabBar';
import { Icon, type IconName } from '../../components/icons';
import { Avatar, Empty, T } from '../../components/ui';
import { listNotifications, markNotificationsRead, type AppNotification } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { timeAgo } from '../../lib/format';
import { giftType } from '../../lib/gifts';
import { useRealtime } from '../../lib/useRealtime';
import { useTheme } from '../../theme/ThemeProvider';

/** One row in the list: likes on the same topic are grouped ("Zoe and 3 others liked…"). */
type Row = {
  key: string;
  latest: AppNotification;
  others: number;
  unread: boolean;
};

function group(list: AppNotification[]): Row[] {
  const rows: Row[] = [];
  const likesByTopic = new Map<string, Row>();
  for (const n of list) {
    if (n.kind === 'like' && n.topic_id) {
      const row = likesByTopic.get(n.topic_id);
      if (row) {
        row.others += 1;
        row.unread ||= !n.read_at;
        continue;
      }
      const fresh: Row = { key: `like-${n.topic_id}`, latest: n, others: 0, unread: !n.read_at };
      likesByTopic.set(n.topic_id, fresh);
      rows.push(fresh);
    } else {
      rows.push({ key: n.id, latest: n, others: 0, unread: !n.read_at });
    }
  }
  return rows;
}

const LOOK: Record<AppNotification['kind'], { icon: IconName; tint: string }> = {
  like: { icon: 'heart', tint: '#FF3040' },
  comment: { icon: 'comment', tint: '#2F6FB0' },
  request_accepted: { icon: 'check', tint: '#15803D' },
  missed_call: { icon: 'phoneMissed', tint: '#B45309' },
  five_stars: { icon: 'phone', tint: '#D97706' },
  gift: { icon: 'medal', tint: '#A16207' },
};

function describe(r: Row) {
  const n = r.latest;
  const who = r.others ? `${n.username} and ${r.others} ${r.others === 1 ? 'other' : 'others'}` : n.username;
  switch (n.kind) {
    case 'like':
      return { title: `${who} liked your topic`, detail: n.topic_body ? `“${n.topic_body}”` : null };
    case 'comment':
      return { title: `${who} commented on your topic`, detail: n.preview ? `“${n.preview}”` : null };
    case 'request_accepted':
      return { title: `${who} accepted your call request`, detail: null };
    case 'missed_call':
      return { title: `Missed call from ${who}`, detail: 'Send a call request or a message to reach them.' };
    case 'gift':
      return { title: `${who} gave you a gift`, detail: giftType(n.preview)?.name ?? null };
    case 'five_stars':
      // Who rated stays private.
      return { title: 'Someone gave your call 5 stars', detail: 'Your first 5-star call! Here are 10 free call minutes as a thank-you.' };
  }
}

export default function Alerts() {
  const { colors } = useTheme();
  const { session } = useAuth();
  const { scrollY, onScroll } = useCollapsingTitle();
  const tabSpace = useTabBarSpace(20);
  const [list, setList] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setList(await listNotifications());
    } catch {
      // Shown as an empty list; pull to refresh to try again.
    } finally {
      setLoading(false);
    }
  }, []);

  // Opening the tab shows what's new, then marks it all as seen (which clears the badge).
  // Unread rows stay highlighted until you leave the tab.
  useFocusEffect(
    useCallback(() => {
      load().then(() => markNotificationsRead().catch(() => {}));
      // Backup for live updates while you're looking at the list.
      const t = setInterval(() => load().then(() => markNotificationsRead().catch(() => {})), 15000);
      return () => {
        clearInterval(t);
        setList((l) => l.map((n) => (n.read_at ? n : { ...n, read_at: new Date().toISOString() })));
      };
    }, [load]),
  );
  useRealtime(
    'alerts-tab',
    [{ table: 'notifications', event: 'INSERT', filter: `user_id=eq.${session?.user.id}` }],
    () => load().then(() => markNotificationsRead().catch(() => {})),
    !!session,
  );

  const rows = useMemo(() => group(list), [list]);

  const open = (n: AppNotification) => {
    if (n.kind === 'five_stars') return;
    if (n.kind === 'gift') {
      if (n.gift_id) router.push({ pathname: '/gift/[id]', params: { id: n.gift_id } });
      return;
    }
    if ((n.kind === 'like' || n.kind === 'comment') && n.topic_id) {
      router.push({ pathname: '/topic/[id]', params: { id: n.topic_id } });
    } else {
      router.push({ pathname: '/user/[id]', params: { id: n.actor_id } });
    }
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <Animated.FlatList
        data={rows}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyExtractor={(r) => r.key}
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
          <View style={{ gap: 8, marginBottom: 4 }}>
            <T variant="title">Notifications</T>
            <T variant="small" muted>
              Likes and comments on your topics, call requests people accepted, calls you missed, gifts, and 5-star calls.
            </T>
          </View>
        }
        contentContainerStyle={{ padding: 20, paddingTop: 8, gap: 8, paddingBottom: tabSpace }}
        renderItem={({ item }) => {
          const n = item.latest;
          const look = LOOK[n.kind];
          const text = describe(item);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${text.title}${item.unread ? ', new' : ''}, ${timeAgo(n.created_at)}`}
              onPress={() => open(n)}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                padding: 12,
                borderRadius: 16,
                backgroundColor: item.unread ? colors.noticeBg : colors.card,
                borderWidth: 0.5,
                borderColor: colors.border,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <View>
                {n.kind === 'five_stars' ? (
                  // Keep the rater anonymous: a star instead of their photo.
                  <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#FEF3C7', alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontSize: 24, color: '#F59E0B' }}>★</Text>
                  </View>
                ) : (
                  <Avatar name={n.username} path={n.avatar_path} size={44} />
                )}
                <View
                  style={{
                    position: 'absolute', right: -4, bottom: -4, width: 22, height: 22, borderRadius: 11,
                    backgroundColor: look.tint, alignItems: 'center', justifyContent: 'center',
                    borderWidth: 2, borderColor: item.unread ? colors.noticeBg : colors.card,
                  }}
                >
                  <Icon name={look.icon} size={12} color="#FFFFFF" filled={n.kind === 'like'} strokeWidth={2.4} />
                </View>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <T variant="label">{text.title}</T>
                {text.detail ? (
                  <T variant="small" muted numberOfLines={1}>
                    {text.detail}
                  </T>
                ) : null}
                <T variant="small" muted>{timeAgo(n.created_at)}</T>
              </View>
              {item.unread ? (
                <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accent }} accessibilityElementsHidden />
              ) : null}
            </Pressable>
          );
        }}
        ListEmptyComponent={
          loading ? (
            <RowSkeletons count={4} inset={0} />
          ) : (
            <Empty
              title="All quiet for now"
              body="When people like or comment on your topics, or try to call you, you’ll see it here."
            />
          )
        }
      />
      <CompactTitleBar title="Notifications" scrollY={scrollY} />
    </SafeAreaView>
  );
}
