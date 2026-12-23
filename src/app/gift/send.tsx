import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import type { PurchasesStoreProduct } from 'react-native-purchases';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from '../../components/icons';
import { Button, Empty, T } from '../../components/ui';
import {
  buyGift, getGiftOptions, getGiftProducts, GIFTS, sendFreeGift, sendPaidGift, unusedGifts,
  type GiftId, type GiftOptions, type GiftType,
} from '../../lib/gifts';
import { haptic } from '../../lib/haptics';
import { fonts } from '../../theme/colors';
import { useTheme } from '../../theme/ThemeProvider';

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'sticker', label: 'Stickers' },
  { key: 'medal', label: 'Medals' },
] as const;

/** Pick a gift, add a note, and give it to someone. */
export default function SendGift() {
  const { to, name } = useLocalSearchParams<{ to: string; name?: string }>();
  const who = name || 'them';
  const { colors } = useTheme();
  const [options, setOptions] = useState<GiftOptions | null>(null);
  const [failed, setFailed] = useState(false);
  const [products, setProducts] = useState<Map<string, PurchasesStoreProduct> | null>(null);
  // Paid for earlier but never delivered: those can be sent without paying again.
  const [unused, setUnused] = useState<Partial<Record<GiftId, number>>>({});
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('all');
  const [picked, setPicked] = useState<GiftType>(GIFTS[0]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const load = useCallback(async () => {
    if (!to) return;
    setFailed(false);
    getGiftProducts().then(setProducts, () => setProducts(new Map()));
    unusedGifts().then(setUnused, () => {});
    try {
      setOptions(await getGiftOptions(to));
    } catch {
      setFailed(true);
    }
  }, [to]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  /** What the gift costs right now, and whether it can be sent. */
  const offer = (g: GiftType): { label: string; ready: boolean } => {
    if (!g.product) return options && options.free_left < 1 ? { label: 'Tomorrow', ready: false } : { label: 'Free', ready: true };
    if (unused[g.id]) return { label: 'Paid', ready: true };
    if (!products) return { label: '…', ready: false };
    const p = products.get(g.product);
    return p ? { label: p.priceString, ready: true } : { label: 'Soon', ready: false };
  };

  const send = async () => {
    if (!to || busy) return;
    setBusy(true);
    try {
      // Check they can still get gifts from me before the store asks for money.
      const now = await getGiftOptions(to);
      setOptions(now);
      if (now.blocked_reason) throw new Error(now.blocked_reason);
      const text = now.can_note ? note : '';
      if (!picked.product) {
        await sendFreeGift(to, picked.id, text);
      } else {
        // Ask again whether one is already paid for, so nobody pays twice after a dropped connection.
        const have = await unusedGifts();
        setUnused(have);
        if (!have[picked.id]) {
          const product = products?.get(picked.product);
          if (!product) throw new Error('This gift isn’t on sale yet.');
          if (!(await buyGift(product))) return;
          setUnused({ ...have, [picked.id]: 1 });
        }
        await sendPaidGift(to, picked.id, text);
      }
      haptic.success();
      setSent(true);
    } catch (e) {
      const left = picked.product ? await unusedGifts().catch(() => null) : null;
      if (left) setUnused(left);
      const saved = picked.product && left?.[picked.id];
      Alert.alert(
        'Gift not sent',
        `${e instanceof Error ? e.message : 'Please try again.'}${saved ? '\n\nYour purchase is saved. You can send this gift without paying again.' : ''}`,
      );
    } finally {
      setBusy(false);
    }
  };

  const header = (title: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingTop: 8 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="close" color={colors.text} />
      </Pressable>
      <T variant="label" numberOfLines={1} style={{ flex: 1, textAlign: 'center' }}>{title}</T>
      <View style={{ width: 44 }} />
    </View>
  );

  if (sent) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 }}>
          <Image source={picked.image} resizeMode="contain" accessible={false} style={{ width: 240, height: 240, marginBottom: 16 }} />
          <T variant="title" style={{ textAlign: 'center' }}>Sent to {who}</T>
          <T muted style={{ textAlign: 'center' }}>They can put it on their profile for everyone to see.</T>
        </View>
        <Button title="Done" onPress={() => router.back()} style={{ marginHorizontal: 20, marginBottom: 16 }} />
      </SafeAreaView>
    );
  }

  if (failed || options?.blocked_reason) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        {header('Give a gift')}
        <Empty
          title={failed ? 'Could not load gifts' : 'You can’t give a gift here'}
          body={failed ? 'Check your connection and try again.' : options!.blocked_reason!}
          action={failed ? <Button title="Try again" onPress={load} /> : undefined}
        />
      </SafeAreaView>
    );
  }

  const current = offer(picked);
  const cta = !current.ready
    ? !picked.product ? 'Next free gift tomorrow' : products ? 'Not on sale yet' : 'Loading prices…'
    : !picked.product ? 'Send for free' : unused[picked.id] ? 'Send (already paid)' : `Send for ${current.label}`;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {header(`Gift for ${who}`)}
        <View style={{ flexShrink: 1, alignItems: 'center', paddingHorizontal: 24, paddingBottom: 14, overflow: 'hidden' }}>
          <Image source={picked.image} resizeMode="contain" accessible={false} style={{ width: 170, height: 170, flexShrink: 1 }} />
          <T variant="heading" style={{ marginTop: 8 }}>{picked.name}</T>
          <T variant="small" muted>{picked.line}</T>
        </View>

        <View style={{ flex: 1, minHeight: 260, backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
          <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8 }}>
            {TABS.map((t) => {
              const on = tab === t.key;
              return (
                <Pressable
                  key={t.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => { haptic.select(); setTab(t.key); }}
                  style={{ height: 40, paddingHorizontal: 18, borderRadius: 20, justifyContent: 'center', backgroundColor: on ? colors.chipOnBg : colors.fill }}
                >
                  <Text style={{ fontFamily: fonts.bodySemi, fontSize: 14, color: on ? colors.chipOnFg : colors.text }}>{t.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 10, paddingBottom: 12 }}>
            {GIFTS.filter((g) => tab === 'all' || g.kind === tab).map((g) => {
              const on = g.id === picked.id;
              const o = offer(g);
              return (
                <Pressable
                  key={g.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${g.name}, ${o.label}`}
                  accessibilityState={{ selected: on }}
                  onPress={() => { haptic.select(); setPicked(g); }}
                  style={{ width: '33.33%', padding: 4 }}
                >
                  <View
                    style={{
                      alignItems: 'center', paddingVertical: 9, paddingHorizontal: 2, borderRadius: 16, borderWidth: 2, gap: 2,
                      borderColor: on ? colors.toggleOn : 'transparent', backgroundColor: on ? colors.noticeBg : 'transparent',
                    }}
                  >
                    <Image source={g.image} resizeMode="contain" accessible={false} style={{ width: 72, height: 72, opacity: o.ready || !o.label.trim() ? 1 : 0.55 }} />
                    <Text numberOfLines={1} style={{ marginTop: 4, fontFamily: fonts.bodySemi, fontSize: 13, color: colors.text }}>
                      {g.id === 'best_friend' ? 'Best Friend' : g.name}
                    </Text>
                    <T variant="small" muted>{o.label}</T>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          <SafeAreaView edges={['bottom']} style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, gap: 10, borderTopWidth: 1, borderTopColor: colors.border }}>
            {options?.can_note ? (
              <TextInput
                accessibilityLabel="Add a note"
                value={note}
                onChangeText={setNote}
                placeholder="Add a note (optional)"
                placeholderTextColor={colors.muted}
                maxLength={140}
                returnKeyType="done"
                style={{ height: 46, borderRadius: 23, backgroundColor: colors.fill, paddingHorizontal: 18, fontFamily: fonts.body, fontSize: 16, color: colors.text }}
              />
            ) : options ? (
              <T variant="small" muted style={{ textAlign: 'center' }}>You can add a note once you two are chatting.</T>
            ) : (
              <ActivityIndicator color={colors.muted} />
            )}
            <Button title={cta} loading={busy} disabled={!options || !current.ready} onPress={send} />
          </SafeAreaView>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
