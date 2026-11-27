import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { joinRoom, listLiveRooms, type LiveRoom } from '../lib/api';
import { haptic } from '../lib/haptics';
import { useRealtime } from '../lib/useRealtime';
import { fonts } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from './icons';
import { Avatar, PressableScale, T } from './ui';

const CARD_W = 232;

/** "Live rooms" row at the top of the Topics feed: start a room, or hop into one that's live. */
export function LiveRoomsStrip() {
  const { colors } = useTheme();
  const [rooms, setRooms] = useState<LiveRoom[]>([]);

  const load = useCallback(async () => {
    try {
      setRooms(await listLiveRooms());
    } catch {
      // The feed still works without rooms; try again on the next refresh.
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
      const t = setInterval(load, 20000);
      return () => clearInterval(t);
    }, [load]),
  );
  useRealtime('rooms-strip', [{ table: 'rooms' }], load);

  const open = async (room: LiveRoom) => {
    try {
      if (!room.i_am_in) await joinRoom(room.id);
      haptic.tap();
      router.push({ pathname: '/room/[id]', params: { id: room.id } });
    } catch (e) {
      Alert.alert('Can’t join', e instanceof Error ? e.message : '');
    }
  };

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
          {rooms.length ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#EF4444' }} /> : null}
          <T variant="caps" muted>{rooms.length ? `Live rooms · ${rooms.length}` : 'Live rooms'}</T>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="See all rooms" hitSlop={10} onPress={() => router.push('/rooms')}>
          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 14, color: colors.accentText }}>See all</Text>
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -20 }}
        contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}
        snapToInterval={CARD_W + 10}
        decelerationRate="fast"
      >
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Start a room"
          onPress={() => router.push('/room/new')}
          scaleTo={0.97}
          style={{
            width: rooms.length ? 128 : CARD_W,
            minHeight: 128,
            borderRadius: 20,
            padding: 14,
            justifyContent: 'space-between',
            backgroundColor: colors.card,
            borderWidth: 1.5,
            borderStyle: 'dashed',
            borderColor: colors.accent,
          }}
        >
          <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
            <Icon name="mic" size={19} color={colors.onAccent} />
          </View>
          <View style={{ gap: 2 }}>
            <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.text }}>Start a room</Text>
            {rooms.length ? null : (
              <T variant="small" muted>No one’s live yet. Open a room and people can listen in.</T>
            )}
          </View>
        </PressableScale>

        {rooms.map((room) => (
          <RoomMini key={room.id} room={room} onPress={() => open(room)} />
        ))}
      </ScrollView>
    </View>
  );
}

function RoomMini({ room, onPress }: { room: LiveRoom; onPress: () => void }) {
  const { colors } = useTheme();
  const people = Number(room.speaker_count) + Number(room.listener_count);
  const avatars = (room.speaker_avatars.length ? room.speaker_avatars : [room.host_avatar]).slice(0, 3);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${room.title}, hosted by ${room.host_username}, ${people} in the room`}
      onPress={onPress}
      scaleTo={0.97}
      style={{ width: CARD_W, minHeight: 128, borderRadius: 20, padding: 14, gap: 8, backgroundColor: colors.card }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(239,68,68,0.14)' }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#EF4444' }} />
          <Text style={{ fontFamily: fonts.bodyBold, fontSize: 10, letterSpacing: 0.6, color: '#EF4444' }}>LIVE</Text>
        </View>
        {room.is_private ? <Icon name="lock" size={12} color={colors.muted} /> : null}
        {room.who_can_join === 'women' ? <Text style={{ fontFamily: fonts.bodySemi, fontSize: 11, color: '#DB2777' }}>Women</Text> : null}
        {room.tag ? <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 12, color: colors.accentText }}>#{room.tag}</Text> : <View style={{ flex: 1 }} />}
        {room.i_am_in ? <Text style={{ fontFamily: fonts.bodySemi, fontSize: 11, color: colors.accentText }}>You’re in</Text> : null}
      </View>
      <Text numberOfLines={2} style={{ fontFamily: fonts.displaySemi, fontSize: 16, lineHeight: 20, color: colors.text }}>
        {room.title}
      </Text>
      <View style={{ flex: 1 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flexDirection: 'row' }}>
          {avatars.map((a, i) => (
            <View key={i} style={{ marginLeft: i ? -8 : 0, borderRadius: 14, borderWidth: 2, borderColor: colors.card }}>
              <Avatar name={i === 0 ? room.host_username : ' '} path={a} size={24} />
            </View>
          ))}
        </View>
        <T variant="small" muted numberOfLines={1} style={{ flex: 1 }}>
          {room.host_is_friend ? `${room.host_username} · ` : ''}{people} {people === 1 ? 'person' : 'people'}
        </T>
      </View>
    </PressableScale>
  );
}
