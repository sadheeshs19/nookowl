import { router } from 'expo-router';
import { type ReactElement } from 'react';
import { Alert, Animated, Pressable, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { RowSkeletons } from './Skeleton';
import { Icon } from './icons';
import { Avatar, Button, Empty, T } from './ui';
import { deleteTopicNote, getOrStartConversation, report, type TopicNote } from '../lib/api';
import { timeAgo } from '../lib/format';
import { useTheme } from '../theme/ThemeProvider';

/** The Notes section of the Inbox: private notes people sent about my topics. */
export function NotesList({
  notes,
  unread,
  loading,
  reload,
  header,
  bottomSpace,
  onScroll,
}: {
  notes: TopicNote[];
  /** Notes that were new when the tab was opened; they stay highlighted until you leave. */
  unread: Set<string>;
  loading: boolean;
  reload: () => void;
  header: ReactElement;
  bottomSpace: number;
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
}) {
  const { colors } = useTheme();

  const reply = async (n: TopicNote) => {
    try {
      const conv = await getOrStartConversation(n.from_id);
      router.push({ pathname: '/chat/[id]', params: { id: conv.id, topic: n.topic_body } });
    } catch (e) {
      Alert.alert('Could not start a chat', e instanceof Error ? e.message : '');
    }
  };

  const more = (n: TopicNote) =>
    Alert.alert(`Note from ${n.username}`, undefined, [
      {
        text: 'Delete note',
        style: 'destructive',
        onPress: () =>
          deleteTopicNote(n.id)
            .then(reload)
            .catch((e) => Alert.alert('Could not delete', e instanceof Error ? e.message : '')),
      },
      {
        text: 'Report',
        onPress: () =>
          report({ userId: n.from_id, topicId: n.topic_id }, `Note: ${n.body}`)
            .then(() => Alert.alert('Thanks', 'Our team will review this.'))
            .catch(() => {}),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);

  return (
    <Animated.FlatList
      data={notes}
      onScroll={onScroll}
      scrollEventThrottle={16}
      ListHeaderComponent={header}
      keyExtractor={(n) => n.id}
      contentContainerStyle={{ gap: 10, paddingBottom: bottomSpace }}
      renderItem={({ item }) => {
        const isNew = unread.has(item.id);
        return (
          <View
            style={{
              marginHorizontal: 20,
              padding: 14,
              gap: 10,
              borderRadius: 16,
              borderWidth: 0.5,
              borderColor: colors.border,
              backgroundColor: isNew ? colors.noticeBg : colors.card,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`View ${item.username}’s profile`}
                onPress={() => router.push({ pathname: '/user/[id]', params: { id: item.from_id } })}
              >
                <Avatar name={item.username} path={item.avatar_path} size={44} />
              </Pressable>
              <View style={{ flex: 1, gap: 2 }}>
                <T variant="label">
                  {item.username}
                  {isNew ? <T variant="small" style={{ color: colors.accentText }}>  · New</T> : null}
                </T>
                <T variant="small" muted numberOfLines={1}>
                  On your topic “{item.topic_body}” · {timeAgo(item.created_at)}
                </T>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="More options"
                hitSlop={8}
                onPress={() => more(item)}
                style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
              >
                <Icon name="more" size={20} color={colors.muted} />
              </Pressable>
            </View>
            <T>{item.body}</T>
            <Button
              kind="secondary"
              title="Reply"
              icon={<Icon name="message" size={18} color={colors.text} />}
              onPress={() => reply(item)}
            />
          </View>
        );
      }}
      ListEmptyComponent={
        loading ? (
          <RowSkeletons />
        ) : (
          <Empty
            title="No notes yet"
            body="When someone sends you a note about one of your topics, it shows up here."
            action={<Button kind="secondary" title="Post a topic" onPress={() => router.push('/topic/new')} />}
          />
        )
      }
    />
  );
}
