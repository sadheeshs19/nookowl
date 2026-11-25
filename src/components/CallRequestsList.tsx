import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { Alert, Animated, Modal, Pressable, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { RowSkeletons } from './Skeleton';
import { Avatar, Button, Empty, T } from './ui';
import { haptic } from '../lib/haptics';
import { acceptCallRequest, declineCallRequest, getCallRequests } from '../lib/api';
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
  // The request whose details are showing in the bottom sheet.
  const [open, setOpen] = useState<CallRequest | null>(null);
  const insets = useSafeAreaInsets();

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
    <>
    <Animated.FlatList
      data={list}
      onScroll={onScroll}
      scrollEventThrottle={16}
      ListHeaderComponent={
        <View style={{ gap: 14, marginBottom: 4 }}>
          {header}
          <T variant="small" muted>
            People who want to talk with you. Requests expire after 15 minutes. When you accept, we ring them, and the call is free for you.
          </T>
        </View>
      }
      keyExtractor={(r) => r.id}
      // Just their photos at first; tap one to see who it is and accept or decline.
      numColumns={COLS}
      columnWrapperStyle={{ gap: 14 }}
      contentContainerStyle={{ padding: 20, paddingTop: 8, gap: 16, paddingBottom: bottomSpace }}
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Talk request from ${item.from_profile?.username ?? 'someone'}. Tap to see details`}
          onPress={() => setOpen(item)}
          style={({ pressed }) => ({ flex: 1 / COLS, alignItems: 'center', gap: 6, opacity: pressed ? 0.7 : 1 })}
        >
          <TimerRing createdAt={item.created_at} expiresAt={item.expires_at}>
            <Avatar name={item.from_profile?.username} path={item.from_profile?.avatar_path} size={80} />
          </TimerRing>
          <T variant="small" numberOfLines={1} style={{ maxWidth: '100%', textAlign: 'center' }}>
            {item.from_profile?.username ?? 'Someone'}
          </T>
        </Pressable>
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
    <Modal visible={!!open} transparent animationType="slide" onRequestClose={() => setOpen(null)}>
      <Pressable accessibilityLabel="Close" onPress={() => setOpen(null)} style={{ flex: 1, backgroundColor: colors.overlay }} />
      {open ? (
        <View
          style={{
            backgroundColor: colors.card, borderTopLeftRadius: 26, borderTopRightRadius: 26,
            padding: 20, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 16) + 8, gap: 16, alignItems: 'center',
          }}
        >
          <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border2 }} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`View ${open.from_profile?.username ?? 'their'} profile`}
            onPress={() => {
              const id = open.from_id;
              setOpen(null);
              router.push({ pathname: '/user/[id]', params: { id } });
            }}
            style={{ alignItems: 'center', gap: 6 }}
          >
            <Avatar name={open.from_profile?.username} path={open.from_profile?.avatar_path} size={88} />
            <T variant="heading">{open.from_profile?.username ?? 'Someone'}</T>
            <T variant="small" muted>
              Wants to talk · {timeAgo(open.created_at)} · expires in {minutesLeft(open.expires_at)}
            </T>
            <T variant="small" style={{ color: colors.accentText }}>View profile</T>
          </Pressable>
          <View style={{ flexDirection: 'row', gap: 8, alignSelf: 'stretch' }}>
            <Button
              kind="secondary"
              title="Decline"
              style={{ flex: 1 }}
              onPress={() => {
                const id = open.id;
                setOpen(null);
                decline(id);
              }}
              disabled={busyId === open.id}
            />
            <Button
              title="Accept"
              color={colors.onCall}
              style={{ flex: 1.4, backgroundColor: colors.call }}
              onPress={() => {
                const r = open;
                setOpen(null);
                accept(r);
              }}
              loading={busyId === open.id}
            />
          </View>
        </View>
      ) : null}
    </Modal>
    </>
  );
}

const COLS = 3;


const RING = 92; // avatar 80 + a little space + the ring itself
const STROKE = 3;

/**
 * The yellow ring around a request's photo is its timer: it runs down as the request
 * gets closer to expiring, and turns grey in the last 2 minutes.
 */
function TimerRing({ createdAt, expiresAt, children }: { createdAt: string; expiresAt: string; children: ReactNode }) {
  const { colors } = useTheme();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 10000);
    return () => clearInterval(t);
  }, []);
  const start = new Date(createdAt).getTime();
  const end = new Date(expiresAt).getTime();
  const left = Math.max(0, end - now);
  const fraction = end > start ? Math.min(1, left / (end - start)) : 0;
  const urgent = left < 2 * 60 * 1000;
  const r = (RING - STROKE) / 2;
  const circ = 2 * Math.PI * r;
  return (
    <View style={{ width: RING, height: RING, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={RING} height={RING} style={{ position: 'absolute' }}>
        {/* Faint full track, then the time that's left on top, starting at 12 o'clock */}
        <Circle cx={RING / 2} cy={RING / 2} r={r} stroke={colors.border2} strokeWidth={STROKE} fill="none" />
        <Circle
          cx={RING / 2}
          cy={RING / 2}
          r={r}
          stroke={urgent ? colors.muted : colors.call}
          strokeWidth={STROKE}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circ * fraction} ${circ}`}
          transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
        />
      </Svg>
      {children}
    </View>
  );
}
