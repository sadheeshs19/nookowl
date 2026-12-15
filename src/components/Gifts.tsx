import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { PurchasesStoreProduct } from 'react-native-purchases';
import Svg, { Defs, LinearGradient, Rect, Stop, SvgXml } from 'react-native-svg';
import { track } from '../lib/analytics';
import { useCredits } from '../lib/credits';
import {
  buyGift,
  canSendGift,
  deliverPendingGifts,
  FREE_GIFTS,
  getFreeGiftsLeft,
  getGiftProducts,
  GIFT_BY_ID,
  GIFT_LINES,
  PAID_GIFTS,
  sendFreeGift,
  TITLE_BY_ID,
  type Gift,
  type GiftId,
  type GiftLine,
  type GiftTier,
  type ShelfItem,
  type TitleId,
} from '../lib/gifts';
import { haptic } from '../lib/haptics';
import { fonts } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { GIFT_SVG } from './giftArt';
import { Button, T } from './ui';

// ---------------------------------------------------------------- art and tiles
export function GiftArt({ gift, size }: { gift: GiftId; size: number }) {
  return <SvgXml xml={GIFT_SVG[gift]} width={size} height={size} />;
}

type PaidTier = Exclude<GiftTier, 'free'>;

/** How each tier's tile looks: paid ones are gold, silver or dark velvet, so they feel worth it. */
const TILE: Record<PaidTier, { from: string; to: string; border: string; width: number; name: string; price: string; tag?: string }> = {
  keepsake: { from: '#FFFBEB', to: '#FEF3C7', border: '#F3D9A4', width: 1.2, name: '#231E1A', price: '#A16207' },
  silver: { from: '#FFFFFF', to: '#EEF2F7', border: '#9CA3AF', width: 1.6, name: '#231E1A', price: '#4B5563' },
  rare: { from: '#FFFBEB', to: '#FDE68A', border: '#D97706', width: 2, name: '#231E1A', price: '#92400E', tag: 'Rare' },
  legendary: { from: '#3B3355', to: '#0F0D19', border: '#FBBF24', width: 2, name: '#FEF3C7', price: '#FCD34D', tag: 'Legendary' },
};

const MOON = "<svg viewBox='0 0 16 16'><path d='M9 1a7 7 0 1 0 6 10A6 6 0 0 1 9 1z' fill='#D97706'/></svg>";

function TileBackground({ tier, id }: { tier: PaidTier; id: string }) {
  const t = TILE[tier];
  return (
    <Svg style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} width="100%" height="100%">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={t.from} />
          <Stop offset="1" stopColor={t.to} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

function GiftTile({
  gift,
  price,
  selected,
  dim,
  onPress,
  style,
}: {
  gift: Gift;
  price: string;
  selected: boolean;
  dim?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const look = gift.tier === 'free' ? null : TILE[gift.tier];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${gift.fullName}, ${price}`}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={[
        {
          borderRadius: 16,
          paddingVertical: 10,
          paddingHorizontal: 6,
          alignItems: 'center',
          gap: 4,
          opacity: dim ? 0.45 : 1,
          overflow: 'hidden',
        },
        look
          ? { borderWidth: look.width, borderColor: look.border }
          : { backgroundColor: colors.bg, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border2 },
        selected ? { borderWidth: 2.5, borderStyle: 'solid', borderColor: colors.accent } : null,
        style,
      ]}
    >
      {look ? <TileBackground tier={gift.tier as PaidTier} id={`tile-${gift.id}`} /> : null}
      {look?.tag ? (
        <View
          style={{
            position: 'absolute',
            top: 6,
            right: 6,
            paddingHorizontal: 5,
            paddingVertical: 1,
            borderRadius: 6,
            backgroundColor: gift.tier === 'legendary' ? '#FBBF24' : '#D97706',
          }}
        >
          <Text style={{ fontFamily: fonts.bodyBold, fontSize: 8, letterSpacing: 0.5, color: gift.tier === 'legendary' ? '#1E1B2E' : '#FFFFFF' }}>
            {look.tag.toUpperCase()}
          </Text>
        </View>
      ) : null}
      <GiftArt gift={gift.id} size={56} />
      <Text numberOfLines={1} style={{ fontFamily: fonts.bodySemi, fontSize: 12, color: look?.name ?? colors.text }}>
        {gift.name}
      </Text>
      <Text style={{ fontFamily: fonts.bodyBold, fontSize: 12, color: look?.price ?? colors.online }}>{price}</Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------- the send sheet
export function GiftSheet({
  visible,
  to,
  toName,
  onClose,
  onSent,
}: {
  visible: boolean;
  to: string;
  toName: string;
  onClose: () => void;
  onSent?: (gift: GiftId) => void;
}) {
  const { colors } = useTheme();
  const { hasPlus } = useCredits();
  const [blocked, setBlocked] = useState<string | null>(null);
  const [freeLeft, setFreeLeft] = useState<number | null>(null);
  const [products, setProducts] = useState<Record<string, PurchasesStoreProduct>>({});
  const [selected, setSelected] = useState<GiftId>('first_prize');
  const [line, setLine] = useState<GiftLine | null>('thanks');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [done, setDone] = useState<GiftId | null>(null);

  useEffect(() => {
    if (!visible) return;
    track('gift_sheet_opened', { from: 'profile' });
    deliverPendingGifts().catch(() => {});
    canSendGift(to).then(setBlocked, () => setBlocked(null));
    getFreeGiftsLeft().then(setFreeLeft, () => setFreeLeft(0));
    getGiftProducts().then(setProducts, () => {});
  }, [visible, to]);

  // Start fresh next time the sheet opens.
  const close = () => {
    setMessage(null);
    setDone(null);
    setBusy(false);
    onClose();
  };

  const gift = GIFT_BY_ID[selected];
  const product = gift.product ? products[gift.product] : undefined;
  const priceOf = (g: Gift) => (g.product ? (products[g.product]?.priceString ?? g.fallbackPrice ?? '') : 'Free');
  const freeOut = freeLeft !== null && freeLeft <= 0;

  const send = async () => {
    setMessage(null);
    if (blocked) {
      setMessage(blocked);
      return;
    }
    setBusy(true);
    try {
      if (gift.tier === 'free') {
        if (freeOut) {
          setMessage(
            hasPlus
              ? 'You’ve sent your 3 free gifts today. More tomorrow.'
              : 'You’ve sent today’s free gift. Another comes tomorrow, or 3 a day with Nooks Plus.',
          );
          return;
        }
        await sendFreeGift(to, gift.id, line);
        setFreeLeft((n) => (n === null ? n : Math.max(n - 1, 0)));
        haptic.success();
        setDone(gift.id);
        onSent?.(gift.id);
        return;
      }
      if (!product) {
        setMessage('This gift isn’t on sale yet. Try again soon.');
        return;
      }
      const result = await buyGift(product, to, gift.id, line);
      if (result === 'cancelled') return;
      haptic.success();
      setDone(gift.id);
      onSent?.(gift.id);
      if (result === 'pending') setMessage('Paid. It’s on its way and will show on their profile in a moment.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'The gift didn’t send. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close} style={{ flex: 1, backgroundColor: colors.overlay }} />
      <SafeAreaView edges={['bottom']} style={{ backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '88%' }}>
        <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginTop: 10, backgroundColor: colors.border2 }} />
        {done ? (
          <View style={{ padding: 24, gap: 14, alignItems: 'center' }}>
            <GiftArt gift={done} size={120} />
            <T variant="heading" style={{ textAlign: 'center' }}>
              {GIFT_BY_ID[done].fullName} sent
            </T>
            <T muted style={{ textAlign: 'center' }}>
              {toName} will see it on their profile.
            </T>
            {message ? (
              <T variant="small" muted style={{ textAlign: 'center' }}>
                {message}
              </T>
            ) : null}
            <Button title="Done" onPress={close} style={{ alignSelf: 'stretch' }} />
          </View>
        ) : (
          <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
            <T variant="heading">Send {toName} a gift</T>
            {blocked ? (
              <View style={{ padding: 12, borderRadius: 14, backgroundColor: colors.noticeBg }}>
                <T variant="small" style={{ color: colors.noticeFg }}>
                  {blocked}
                </T>
              </View>
            ) : null}

            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <T variant="caps" muted>
                  Free today
                </T>
                <T variant="small" muted>
                  {freeLeft === null ? ' ' : freeLeft > 0 ? `${freeLeft} left` : 'Used for today'}
                </T>
              </View>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {FREE_GIFTS.map((g) => (
                  <GiftTile key={g.id} gift={g} price="Free" selected={selected === g.id} dim={freeOut} onPress={() => setSelected(g.id)} style={{ flex: 1 }} />
                ))}
              </View>
              <T variant="small" muted>
                For people you’ve talked to. {hasPlus ? '3 a day with Nooks Plus.' : '1 a day, or 3 with Nooks Plus.'}
              </T>
            </View>

            <View style={{ gap: 8 }}>
              <T variant="caps" muted>
                Keepsakes
              </T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {PAID_GIFTS.map((g) => (
                  <GiftTile key={g.id} gift={g} price={priceOf(g)} selected={selected === g.id} onPress={() => setSelected(g.id)} style={{ width: '31%' }} />
                ))}
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center', padding: 12, borderRadius: 16, backgroundColor: colors.surface }}>
              <GiftArt gift={gift.id} size={64} />
              <View style={{ flex: 1, gap: 2 }}>
                <T variant="label">{gift.fullName}</T>
                <T variant="small" muted>
                  {gift.blurb}
                </T>
              </View>
            </View>

            <View style={{ gap: 8 }}>
              <T variant="caps" muted>
                Add a line
              </T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {GIFT_LINES.map((l) => {
                  const on = line === l.id;
                  return (
                    <Pressable
                      key={l.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      onPress={() => {
                        haptic.select();
                        setLine(on ? null : l.id);
                      }}
                      style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: on ? colors.chipOnBg : colors.fill }}
                    >
                      <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 14, color: on ? colors.chipOnFg : colors.text }}>{l.text}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {message ? (
              <T variant="small" style={{ color: colors.danger }}>
                {message}
              </T>
            ) : null}
            <Button
              title={`Send ${gift.fullName} · ${priceOf(gift)}`}
              onPress={send}
              loading={busy}
              disabled={!!blocked}
              color={colors.onCall}
              style={{ backgroundColor: colors.call }}
            />
            {gift.tier !== 'free' ? (
              <T variant="small" muted style={{ textAlign: 'center' }}>
                A one-time purchase. It stays on {toName}’s profile and can’t be passed on.
              </T>
            ) : null}
          </ScrollView>
        )}
      </SafeAreaView>
    </Modal>
  );
}

// ---------------------------------------------------------------- shelf and titles
export function GiftShelf({ items, mine, onSend }: { items: ShelfItem[]; mine?: boolean; onSend?: () => void }) {
  const { colors } = useTheme();
  const total = items.reduce((n, i) => n + i.count, 0);
  if (!items.length && !mine && !onSend) return null;
  return (
    <View style={{ gap: 10, padding: 14, borderRadius: 18, backgroundColor: colors.card, borderWidth: 0.5, borderColor: colors.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <T variant="label">Gifts{total ? ` · ${total}` : ''}</T>
        {onSend ? (
          <Pressable accessibilityRole="button" onPress={onSend} hitSlop={8}>
            <T variant="small" style={{ color: colors.accentText, fontFamily: fonts.bodySemi }}>
              Send a gift
            </T>
          </Pressable>
        ) : null}
      </View>
      {items.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
          {items.map((i) => (
            <View key={i.gift} style={{ alignItems: 'center', width: 64 }} accessibilityLabel={`${i.count} ${GIFT_BY_ID[i.gift].fullName}`}>
              <GiftArt gift={i.gift} size={56} />
              {i.count > 1 ? (
                <View
                  style={{
                    position: 'absolute',
                    top: 0,
                    right: 2,
                    minWidth: 20,
                    height: 20,
                    paddingHorizontal: 5,
                    borderRadius: 10,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: colors.text,
                  }}
                >
                  <Text style={{ fontFamily: fonts.bodyBold, fontSize: 11, color: colors.bg }}>×{i.count}</Text>
                </View>
              ) : null}
              <Text numberOfLines={1} style={{ fontFamily: fonts.body, fontSize: 11, color: colors.muted }}>
                {GIFT_BY_ID[i.gift].name}
              </Text>
            </View>
          ))}
        </ScrollView>
      ) : (
        <T variant="small" muted>
          {mine ? 'Gifts people send you after a talk show here.' : 'No gifts yet. Be the first to send one.'}
        </T>
      )}
    </View>
  );
}

/** The title someone chose to show, as a small gold pill by their name. */
export function TitleChip({ title, onPress }: { title: TitleId; onPress?: () => void }) {
  const body = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        alignSelf: 'flex-start',
        paddingHorizontal: 9,
        paddingVertical: 3,
        borderRadius: 999,
        backgroundColor: '#FEF3C7',
        borderWidth: 1,
        borderColor: '#F3D9A4',
      }}
    >
      <SvgXml xml={MOON} width={11} height={11} />
      <Text style={{ fontFamily: fonts.bodySemi, fontSize: 12, color: '#92400E' }}>{TITLE_BY_ID[title].name}</Text>
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Title: ${TITLE_BY_ID[title].name}`} onPress={onPress} style={{ alignSelf: 'flex-start' }}>
      {body}
    </Pressable>
  );
}

/** Shown once when someone earns a new title. */
export function NewTitleModal({ title, onShow, onClose }: { title: TitleId | null; onShow: (t: TitleId) => void; onClose: () => void }) {
  const { colors } = useTheme();
  if (!title) return null;
  const t = TITLE_BY_ID[title];
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <View style={{ alignSelf: 'stretch', padding: 24, gap: 12, borderRadius: 24, backgroundColor: colors.card, alignItems: 'center' }}>
          <T variant="caps" muted>
            New title
          </T>
          <View style={{ paddingHorizontal: 18, paddingVertical: 8, borderRadius: 999, backgroundColor: '#FEF3C7', borderWidth: 1.5, borderColor: '#D97706' }}>
            <Text style={{ fontFamily: fonts.display, fontSize: 24, color: '#92400E' }}>{t.name}</Text>
          </View>
          <T muted style={{ textAlign: 'center' }}>
            {t.how}. Titles are earned, never bought.
          </T>
          <Button title="Show it on my profile" onPress={() => onShow(title)} style={{ alignSelf: 'stretch' }} />
          <Button kind="ghost" title="Not now" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

/** Round gift button that sits beside Call and Chat on someone's profile. */
export function SendGiftButton({ onPress, loading }: { onPress: () => void; loading?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Send a gift"
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={({ pressed }) => ({
        width: 50,
        height: 50,
        borderRadius: 25,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.fill,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {loading ? <ActivityIndicator color={colors.text} /> : <GiftArt gift="first_prize" size={34} />}
    </Pressable>
  );
}
