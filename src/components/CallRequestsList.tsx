import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactElement } from 'react';
import { Alert, Animated, Pressable, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { RowSkeletons } from './Skeleton';
import { Icon } from './icons';
import { Avatar, Button, Card, Empty, T } from './ui';
import { haptic } from '../lib/haptics';
import { acceptCallRequest, acceptRequestWithMessage, declineCallRequest, getCallRequests } from '../lib/api';
import { minutesLeft, timeAgo } from '../lib/format';
import type { CallRequest } from '../lib/types';
import { useRealtime } from '../lib/useRealtime';
import { useTheme } from '../theme/ThemeProvider';

/**
 * Call requests people sent me (requests I've sent stay private). Reloads when the
 * screen is focused, every 30 seconds to drop expired ones, and on any change.
 */
export function useCallRequests() {
  const [list, setList] = useState<CallRequest[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setList((await getCallRequests()).received);
    } catch (e) {
      Alert.alert('Could not load requests', e instanceof Error ? e.message : '');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
      const t = setInterval(load, 30000);
      return () => clearInterval(t);
    }, [load]),
  );
  useRealtime('people-requests', [{ table: 'call_requests' }], load);

  return { list, loading, reload: load };
}

/** The Requests section of the People tab. */
export function CallRequestsList({
  list,
  loading,
  reload,
  header,
  bottomSpace,
  onScroll,
  onDiscover,
}: {
  list: CallRequest[];
  loading: boolean;
  reload: () => void;
  header: ReactElement;
  bottomSpace: number;
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /** Switch to the Discover section. */
  onDiscover: () => void;
}) {
  const { colors } = useTheme();
  const [busyId, setBusyId] = useState<string | null>(null);

  const accept = async (r: CallRequest) => {
    setBusyId(r.id);
    try {
      // Rings the person who asked; the call starts when they pick up.
      const call = await acceptCallRequest(r);
      haptic.success();
      router.push({ pathname: '/call/[id]', params: { id: call.id, name: r.from_profile?.username ?? '' } });
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      Alert.alert(
        'Could not start the call',
        /row-level security/i.test(msg) ? 'They’ve run out of call minutes right now. Try again later.' : msg,
      );
    } finally {
      setBusyId(null);
      reload();
    }
  };

  const message = async (r: CallRequest) => {
    setBusyId(r.id);
    try {
      const conv = await acceptRequestWithMessage(r);
      haptic.success();
      router.push({ pathname: '/chat/[id]', params: { id: conv.id } });
    } catch (e) {
      Alert.alert('Could not open the chat', e instanceof Error ? e.message : '');
    } finally {
      setBusyId(null);
      reload();
    }
  };

  const decline = async (id: string) => {
    setBusyId(id);
    try {
      await declineCallRequest(id);
    } finally {
      setBusyId(null);
      reload();
    }
  };

  return (
    <Animated.FlatList
      data={list}
      onScroll={onScroll}
      scrollEventThrottle={16}
      ListHeaderComponent={
        <View style={{ gap: 14, marginBottom: 4 }}>
          {header}
          <T variant="small" muted>
            People who want to connect with you. You choose how: call them (we ring them, and the call is free for you) or message them. Requests expire after 15 minutes.
          </T>
        </View>
      }
      keyExtractor={(r) => r.id}
      contentContainerStyle={{ padding: 20, paddingTop: 8, gap: 12, paddingBottom: bottomSpace }}
      renderItem={({ item }) => (
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`View ${item.from_profile?.username ?? 'their'} profile`}
              onPress={() => router.push({ pathname: '/user/[id]', params: { id: item.from_id } })}
            >
              <Avatar name={item.from_profile?.username} path={item.from_profile?.avatar_path} size={48} />
            </Pressable>
            <View style={{ flex: 1, gap: 3 }}>
              <T variant="label">{item.from_profile?.username ?? 'Someone'}</T>
              <T variant="small" muted>
                {timeAgo(item.created_at)} · expires in {minutesLeft(item.expires_at)}
              </T>
            </View>
          </View>
          {item.note ? (
            <View style={{ padding: 12, borderRadius: 12, backgroundColor: colors.surface }}>
              <T>“{item.note}”</T>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button kind="secondary" title="Decline" style={{ flex: 1 }} onPress={() => decline(item.id)} disabled={busyId === item.id} />
            <Button
              kind="secondary"
              title="Message"
              style={{ flex: 1 }}
              icon={<Icon name="message" size={18} color={colors.text} />}
              onPress={() => message(item)}
              disabled={busyId === item.id}
            />
            <Button
              title="Call"
              color={colors.onCall}
              style={{ flex: 1, backgroundColor: colors.call }}
              icon={<Icon name="phone" size={18} color={colors.onCall} />}
              onPress={() => accept(item)}
              loading={busyId === item.id}
            />
          </View>
        </Card>
      )}
      ListEmptyComponent={
        loading ? (
          <RowSkeletons count={3} inset={0} />
        ) : (
          <Empty
            title="No requests right now"
            body="Turn on “Open to calls” in your profile so people can find you."
            action={<Button kind="secondary" title="Find people to talk to" onPress={onDiscover} />}
          />
        )
      }
    />
  );
}
