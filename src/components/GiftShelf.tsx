import { Image, Pressable, Text, View } from 'react-native';
import { giftType, type Gift, type GiftType } from '../lib/gifts';
import { fonts } from '../theme/colors';

const WALL = '#45301F';
const PLANK = '#8F5A2F';
const PLANK_EDGE = '#B67A45';

/** One place on the shelf: a gift, or several of the same kind. */
type Spot = { key: string; type: GiftType; count: number; label: string; id: string };

function spotsOf(gifts: Gift[], stack: boolean): Spot[] {
  const groups = new Map<string, Gift[]>();
  for (const g of gifts) {
    const key = stack ? g.gift : g.id;
    groups.set(key, [...(groups.get(key) ?? []), g]);
  }
  return [...groups.entries()].flatMap(([key, list]) => {
    const type = giftType(list[0].gift);
    if (!type) return [];
    const people = new Set(list.map((g) => g.from_id ?? g.id)).size;
    const label = people > 1 ? `from ${people} people` : `from ${list[0].username ?? 'a friend'}`;
    return [{ key, type, count: list.length, label, id: list[0].id }];
  });
}

const rowsOf = <X,>(list: X[]) => Array.from({ length: Math.ceil(list.length / 3) }, (_, i) => list.slice(i * 3, i * 3 + 3));

/**
 * The gifts someone shows on their profile, on a wooden shelf like the owl's library: medals and
 * ribbons hang from a plank, the rest stand on one. `stack` puts gifts of the same kind together
 * with a count. With `onOpen`, tapping a gift opens it.
 */
export function GiftShelf({ gifts, stack, onOpen }: { gifts: Gift[]; stack?: boolean; onOpen?: (id: string) => void }) {
  const spots = spotsOf(gifts, !!stack);
  if (!spots.length) return null;
  const hanging = rowsOf(spots.filter((s) => s.type.hangs));
  const standing = rowsOf(spots.filter((s) => !s.type.hangs));

  const spot = (s: Spot, hangs: boolean) => (
    <Pressable
      key={s.key}
      accessible
      accessibilityRole={onOpen ? 'button' : 'image'}
      accessibilityLabel={`${s.type.name}${s.count > 1 ? `, ${s.count} of them` : ''}, ${s.label}`}
      disabled={!onOpen}
      onPress={() => onOpen?.(s.id)}
      style={({ pressed }) => ({ flex: 1, alignItems: 'center', opacity: pressed ? 0.7 : 1 })}
    >
      <View style={{ height: 106, justifyContent: hangs ? 'flex-start' : 'flex-end', marginTop: hangs ? -5 : 12, marginBottom: hangs ? 0 : -3 }}>
        <Image source={s.type.image} resizeMode="contain" style={{ width: hangs ? 106 : 94, height: hangs ? 106 : 94 }} />
        {s.count > 1 ? (
          <View style={{ position: 'absolute', right: 0, bottom: 6, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: '#231E1A' }}>
            <Text style={{ fontFamily: fonts.bodySemi, fontSize: 12, color: '#FFFDF9' }}>×{s.count}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
  // Empty places keep a short row lined up with the full ones.
  const filler = (n: number) => Array.from({ length: 3 - n }, (_, i) => <View key={`empty-${i}`} style={{ flex: 1 }} />);
  const labels = (row: Spot[], color: string) => (
    <View style={{ flexDirection: 'row', paddingHorizontal: 8 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {row.map((s) => (
        <Text key={s.key} numberOfLines={1} style={{ flex: 1, textAlign: 'center', paddingHorizontal: 4, fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color }}>
          {s.label}
        </Text>
      ))}
      {filler(row.length)}
    </View>
  );

  return (
    <View style={{ borderRadius: 20, overflow: 'hidden', backgroundColor: WALL }}>
      {hanging.map((row, i) => (
        <View key={`h${i}`}>
          <View style={{ height: 11, backgroundColor: PLANK, borderBottomWidth: 2, borderBottomColor: '#6E4322' }} />
          <View style={{ flexDirection: 'row', paddingHorizontal: 8 }}>
            {row.map((s) => spot(s, true))}
            {filler(row.length)}
          </View>
          <View style={{ paddingTop: 4, paddingBottom: 12 }}>{labels(row, '#F0DFC8')}</View>
        </View>
      ))}
      {standing.map((row, i) => (
        <View key={`s${i}`}>
          {i === 0 && hanging.length ? <View style={{ height: 1, backgroundColor: 'rgba(0,0,0,0.25)' }} /> : null}
          <View style={{ flexDirection: 'row', paddingHorizontal: 8 }}>
            {row.map((s) => spot(s, false))}
            {filler(row.length)}
          </View>
          <View style={{ backgroundColor: PLANK, borderTopWidth: 2, borderTopColor: PLANK_EDGE, paddingVertical: 8 }}>{labels(row, '#FFF6E6')}</View>
        </View>
      ))}
    </View>
  );
}

/** The gift someone wears beside their name. */
export function WornGift({ gifts, size = 32 }: { gifts: Gift[]; size?: number }) {
  const type = giftType(gifts.find((g) => g.worn)?.gift);
  if (!type) return null;
  return <Image source={type.image} resizeMode="contain" accessibilityLabel={`Wearing ${type.name}`} style={{ width: size, height: size }} />;
}
