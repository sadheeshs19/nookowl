import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Animated, Alert, Pressable, Text, View } from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RowSkeletons } from '../../components/Skeleton';
import { CompactTitleBar, useCollapsingTitle } from '../../components/LargeTitle';
import { useTabBarSpace } from '../../components/GlassTabBar';
import { Icon } from '../../components/icons';
import { Avatar, Button, Chip, Empty, Segmented, T } from '../../components/ui';
import { clearConversation, listConversations, listHootsForMe, listTopicNotes, markTopicNotesRead, sendHoot, startCall, type TopicNote } from '../../lib/api';
import { NotesList } from '../../components/NotesList';
import { useAuth } from '../../lib/auth';
import { timeAgo } from '../../lib/format';
import { giftType } from '../../lib/gifts';
import { useCredits } from '../../lib/credits';
import type { ConversationListItem, HootForMe } from '../../lib/types';
import { useRealtime } from '../../lib/useRealtime';
import { fonts } from '../../theme/colors';
import { useTheme } from '../../theme/ThemeProvider';

export default function Inbox() {
  const { colors, isDark } = useTheme();
  // Chat rows are white in light mode (like the chat screen).
  const rowBg = isDark ? colors.bg : '#FFFFFF';
  const { scrollY, onScroll } = useCollapsingTitle();
  const tabSpace = useTabBarSpace(8);
  const { session } = useAuth();
  const me = session?.user.id;
  const params = useLocalSearchParams<{ section?: string }>();
  const [tab, setTab] = useState<'chats' | 'requests'>(params.section === 'notes' || params.section === 'requests' ? 'requests' : 'chats');
  // Requests has two parts: message requests from people you haven't talked to, and notes
  // people sent about your topics.
  const [reqView, setReqView] = useState<'messages' | 'notes'>(params.section === 'notes' ? 'notes' : 'messages');
  const notesView = tab === 'requests' && reqView === 'notes';
  const [notes, setNotes] = useState<TopicNote[]>([]);
  // Notes that were unread when you opened the Notes tab stay highlighted until you leave it.
  const [newNotes, setNewNotes] = useState<Set<string>>(new Set());
  const [items, setItems] = useState<ConversationListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [hoots, setHoots] = useState<HootForMe[]>([]);
  const [busyHoot, setBusyHoot] = useState<string | null>(null);
  const { ensureCanCall } = useCredits();

  const load = useCallback(async () => {
    try {
      const [convs, h, n] = await Promise.all([
        listConversations(),
        listHootsForMe().catch(() => [] as HootForMe[]),
        // Until the notes migration is run, the Notes tab is simply empty.
        listTopicNotes().catch(() => [] as TopicNote[]),
      ]);
      setItems(convs);
      setHoots(h);
      setNotes(n);
    } catch (e) {
      Alert.alert('Could not load your inbox', e instanceof Error ? e.message : '');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useRealtime(
    'inbox',
    [
      { table: 'messages', event: 'INSERT' },
      { table: 'conversations' },
      { table: 'hoots', event: 'INSERT' },
      { table: 'topic_notes', event: 'INSERT', filter: `to_id=eq.${me}` },
    ],
    load,
    !!me,
  );

  const unreadNotes = notes.filter((n) => !n.read_at).length;
  // Looking at the Notes tab marks them as seen (which clears the badge), but keeps them
  // highlighted until you switch away.
  useEffect(() => {
    if (!notesView || !unreadNotes) return;
    const fresh = notes.filter((n) => !n.read_at).map((n) => n.id);
    // Remember which were new, then mark them read locally and on the server.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNewNotes((s) => new Set([...s, ...fresh]));
    setNotes((list) => list.map((n) => (n.read_at ? n : { ...n, read_at: new Date().toISOString() })));
    markTopicNotesRead().catch(() => {});
  }, [notesView, notes, unreadNotes]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!notesView) setNewNotes(new Set());
  }, [notesView]);

  const hootBack = async (h: HootForMe) => {
    setBusyHoot(h.from_id);
    try {
      await sendHoot(h.from_id);
      setHoots((list) => list.filter((x) => x.from_id !== h.from_id));
    } catch (e) {
      Alert.alert('Couldn’t hoot', e instanceof Error ? e.message : '');
    } finally {
      setBusyHoot(null);
    }
  };

  const callBack = async (h: HootForMe) => {
    if (!(await ensureCanCall(h.from_id))) return;
    try {
      const c = await startCall(h.from_id);
      router.push({ pathname: '/call/[id]', params: { id: c.id, name: h.username } });
    } catch (e) {
      Alert.alert('Could not call', e instanceof Error ? e.message : '');
    }
  };

  // A "request" is a conversation someone else started that I haven't accepted yet.
  // Never draw a row without the other person (a missing profile used to close the app).
  const shown = items.filter((c) => c.other);
  const requests = shown.filter((c) => c.status === 'request' && c.created_by !== me);
  const chats = shown.filter((c) => !(c.status === 'request' && c.created_by !== me) && (c.last || c.status === 'active'));
  const list = tab === 'chats' ? chats : requests;

  // Swipe left (or long-press) a chat to delete it for yourself.
  const confirmDelete = (c: ConversationListItem) =>
    Alert.alert(`Delete chat with ${c.other.username}?`, `It’s removed from your Inbox and its history is cleared for you. ${c.other.username} keeps their copy, and if they message again it comes back.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          setItems((all) => all.filter((x) => x.id !== c.id));
          clearConversation(c.id).catch((e) => {
            Alert.alert('Could not delete the chat', e instanceof Error ? e.message : '');
            load();
          });
        },
      },
    ]);

  const header = (
      <View style={{ paddingHorizontal: 20, paddingTop: 8, gap: 14 }}>
            <T variant="title">Inbox</T>
            <Segmented
              value={tab}
              onChange={setTab}
              options={[
                { key: 'chats', label: 'Chats' },
                { key: 'requests', label: requests.length + unreadNotes ? `Requests · ${requests.length + unreadNotes}` : 'Requests' },
              ]}
            />
            {tab === 'requests' ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Chip
                  label={requests.length ? `Messages · ${requests.length}` : 'Messages'}
                  selected={reqView === 'messages'}
                  onPress={() => setReqView('messages')}
                />
                <Chip label={unreadNotes ? `Notes · ${unreadNotes}` : 'Notes'} selected={reqView === 'notes'} onPress={() => setReqView('notes')} />
              </View>
            ) : null}
            {tab === 'chats' && hoots.length ? (
              <View style={{ gap: 8 }}>
                <T variant="caps" muted>Hooted at you</T>
                {hoots.map((h) => (
                  <View
                    key={h.from_id}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: colors.noticeBg }}
                  >
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Open chat with ${h.username}`}
                      onPress={() => router.push({ pathname: '/chat/[id]', params: { id: h.conversation_id } })}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}
                    >
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`View ${h.username}’s profile`}
                        onPress={() => router.push({ pathname: '/user/[id]', params: { id: h.from_id } })}
                      >
                        <Avatar name={h.username} path={h.avatar_path} size={44} />
                        <View style={{ position: 'absolute', right: -4, bottom: -4, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.noticeBg }}>
                          <Icon name="owl" size={13} color={colors.onAccent} />
                        </View>
                      </Pressable>
                      <View style={{ flex: 1, gap: 2 }}>
                        <T variant="label" style={{ color: colors.noticeFg }}>{h.username} hooted at you</T>
                        <T variant="small" style={{ color: colors.noticeFg }}>
                          {timeAgo(h.created_at)} · {h.total} {h.total === 1 ? 'hoot' : 'hoots'} together
                        </T>
                      </View>
                    </Pressable>
                    <Button kind="secondary" title="Hoot back" loading={busyHoot === h.from_id} onPress={() => hootBack(h)} />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Call ${h.username}`}
                      onPress={() => callBack(h)}
                      style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.call, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Icon name="phone" size={18} color={colors.onCall} />
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null}
            {tab === 'requests' && !notesView && requests.length ? (
              <View style={{ flexDirection: 'row', gap: 12, padding: 14, borderRadius: 16, backgroundColor: colors.noticeBg }}>
                <T variant="small" style={{ color: colors.noticeFg, flex: 1 }}>
                  You haven’t talked to these people yet. They can’t see if you’ve read their message until you accept.
                </T>
              </View>
            ) : null}
          </View>
  );

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      {notesView ? (
        <NotesList
          notes={notes}
          unread={newNotes}
          loading={loading}
          reload={load}
          header={header}
          bottomSpace={tabSpace}
          onScroll={onScroll}
        />
      ) : (
      <Animated.FlatList
        data={list}
        onScroll={onScroll}
        scrollEventThrottle={16}
        ListHeaderComponent={header}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ paddingBottom: tabSpace }}
        renderItem={({ item }) => {
          const preview = item.last
            ? item.last.gift
              ? `🎁 ${giftType(item.last.gift)?.name ?? 'A gift'}`
              : item.last.image_path
              ? '📷 Photo'
              : item.last.audio_path
              ? `Voice note · 0:${String(Math.round((item.last.audio_ms ?? 0) / 1000)).padStart(2, '0')}`
              : item.last.body ?? ''
            : 'Say hello';
          return (
            <Swipeable
              // The row needs a solid background so the Delete button stays hidden behind it
              // until you swipe.
              childrenContainerStyle={{ backgroundColor: rowBg }}
              friction={2}
              rightThreshold={60}
              overshootRight={false}
              renderRightActions={(_progress, _translation, methods) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Delete chat with ${item.other.username}`}
                  onPress={() => {
                    methods.close();
                    confirmDelete(item);
                  }}
                  style={{ width: 96, backgroundColor: '#DC2626', alignItems: 'center', justifyContent: 'center', gap: 4 }}
                >
                  <Icon name="trash" size={20} color="#FFFFFF" />
                  <Text style={{ fontFamily: fonts.bodySemi, fontSize: 13, color: '#FFFFFF' }}>Delete</Text>
                </Pressable>
              )}
            >
            <Pressable
              accessibilityRole="button"
              accessibilityActions={[{ name: 'delete', label: 'Delete chat' }]}
              onAccessibilityAction={(e) => {
                if (e.nativeEvent.actionName === 'delete') confirmDelete(item);
              }}
              onLongPress={() => confirmDelete(item)}
              onPress={() => router.push({ pathname: '/chat/[id]', params: { id: item.id } })}
              style={({ pressed }) => ({
                flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 14,
                borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: pressed ? colors.fill : rowBg,
              })}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`View ${item.other.username}’s profile`}
                onPress={() => router.push({ pathname: '/user/[id]', params: { id: item.other.id } })}
              >
                <Avatar name={item.other.username} path={item.other.avatar_path} size={48} />
              </Pressable>
              <View style={{ flex: 1, gap: 3 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <T variant="label">{item.other.username}</T>
                  <T variant="small" muted>{timeAgo(item.last?.created_at ?? item.created_at)}</T>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {item.last?.audio_path ? <Icon name="mic" size={15} color={colors.accentText} /> : null}
                  <T muted numberOfLines={1} style={{ flex: 1 }}>
                    {item.last && item.last.sender_id === me ? `You: ${preview}` : preview}
                  </T>
                </View>
              </View>
            </Pressable>
            </Swipeable>
          );
        }}
        ListEmptyComponent={
          loading ? (
            <RowSkeletons />
          ) : (
            <Empty
              title={tab === 'chats' ? 'No chats yet' : 'No message requests'}
              body={tab === 'chats' ? 'Message someone about their topic, or stay in touch after a good call.' : undefined}
            />
          )
        }
      />
      )}
      <CompactTitleBar title="Inbox" scrollY={scrollY} />
    </SafeAreaView>
  );
}
