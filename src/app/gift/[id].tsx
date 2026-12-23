import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Easing, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Icon } from '../../components/icons';
import { Button, Empty, T } from '../../components/ui';
import { getProfileView } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { giftType, listGifts, setGiftStatus, wearGift, type Gift } from '../../lib/gifts';
import { haptic } from '../../lib/haptics';
import { useReduceMotion } from '../../lib/useReduceMotion';
import { fonts } from '../../theme/colors';
import { DarkTheme, useTheme } from '../../theme/ThemeProvider';

/** Opening one of my gifts, on a dark stage: who it's from, and whether to show it. */
export default function OpenGift() {
  return (
    <DarkTheme>
      <StatusBar style="light" />
      <GiftStage />
    </DarkTheme>
  );
}

function GiftStage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { session } = useAuth();
  const me = session?.user.id;
  const still = useReduceMotion();
  const [gift, setGift] = useState<Gift | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  // It swings in on its ribbon and settles.
  const [land] = useState(() => new Animated.Value(0));

  const load = useCallback(async () => {
    if (!me || !id) return;
    try {
      setGift((await listGifts(me)).find((g) => g.id === id) ?? null);
    } catch {
      setGift(null);
    } finally {
      setLoading(false);
    }
  }, [id, me]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const loaded = !!gift;
  useEffect(() => {
    if (!loaded) return;
    if (still) {
      land.setValue(1);
      return;
    }
    Animated.timing(land, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [land, loaded, still]);

  const act = async (what: () => Promise<void>, close?: boolean) => {
    setBusy(true);
    try {
      await what();
      haptic.success();
      if (close) router.back();
      else await load();
    } catch (e) {
      Alert.alert('Could not update', e instanceof Error ? e.message : '');
    } finally {
      setBusy(false);
    }
  };

  /** Opens our chat, or their profile if we don't chat yet. */
  const thank = async () => {
    if (!gift?.from_id) return;
    const p = await getProfileView(gift.from_id).catch(() => null);
    if (p?.conversation_id) router.replace({ pathname: '/chat/[id]', params: { id: p.conversation_id } });
    else router.replace({ pathname: '/user/[id]', params: { id: gift.from_id } });
  };

  const type = giftType(gift?.gift);
  const close = (
    <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} style={{ alignSelf: 'flex-end', marginRight: 8, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="close" color={colors.text} />
    </Pressable>
  );

  if (!gift || !type) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        {close}
        {loading ? <ActivityIndicator style={{ marginTop: 60 }} color={colors.accent} /> : <Empty title="Gift not found" body="It may have been removed, or this isn’t your gift." />}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      {close}
      <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center', paddingHorizontal: 24, paddingBottom: 16 }}>
        <Text style={{ fontFamily: fonts.body, fontSize: 16, color: colors.muted, textAlign: 'center' }}>
          <Text style={{ fontFamily: fonts.bodySemi, color: colors.text }}>{gift.username ?? 'A friend'}</Text> gave you {type.kind === 'medal' ? (type.id === 'best_friend' ? 'a trophy' : 'a medal') : 'a gift'}
        </Text>
        <View style={{ flex: 1, minHeight: 280, justifyContent: 'center' }}>
          <Animated.Image
            source={type.image}
            resizeMode="contain"
            accessibilityLabel={type.name}
            style={{
              width: 300, height: 300, transformOrigin: 'top',
              opacity: land.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 1] }),
              transform: [
                { translateY: land.interpolate({ inputRange: [0, 0.5, 1], outputRange: [-60, 6, 0] }) },
                { rotate: land.interpolate({ inputRange: [0, 0.5, 0.75, 1], outputRange: ['-14deg', '6deg', '-2deg', '0deg'] }) },
              ],
            }}
          />
        </View>
        <T variant="title" style={{ textAlign: 'center' }}>{type.name}</T>
        {gift.note ? <T style={{ marginTop: 8, textAlign: 'center' }}>“{gift.note}”</T> : <T muted style={{ marginTop: 8, textAlign: 'center' }}>{type.line}</T>}
      </ScrollView>

      <View style={{ paddingHorizontal: 20, paddingBottom: 12, gap: 8 }}>
        {gift.status === 'shown' ? (
          <Button
            title={gift.worn ? 'Stop wearing it' : 'Wear it beside my name'}
            loading={busy}
            onPress={() => act(() => wearGift(gift.id, !gift.worn))}
          />
        ) : (
          <Button title="Put on my profile" loading={busy} onPress={() => act(() => setGiftStatus(gift.id, 'shown'))} />
        )}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {gift.from_id && gift.username ? <Button kind="secondary" title="Say thanks" disabled={busy} onPress={thank} style={{ flex: 1 }} /> : null}
          {gift.status === 'private' ? null : (
            <Button
              kind="secondary"
              title={gift.status === 'shown' ? 'Hide it' : 'Keep it private'}
              disabled={busy}
              onPress={() => act(() => setGiftStatus(gift.id, 'private'), true)}
              style={{ flex: 1 }}
            />
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}
