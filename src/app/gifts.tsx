import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GiftArt } from '../components/Gifts';
import { Group, Row, TILE } from '../components/Grouped';
import { Icon } from '../components/icons';
import { Avatar, Segmented, T, Toggle } from '../components/ui';
import { useAuth } from '../lib/auth';
import { timeAgo } from '../lib/format';
import {
  checkMyTitles,
  deliverPendingGifts,
  GIFT_BY_ID,
  getGiftSettings,
  getReceivedGifts,
  getTitles,
  LINE_TEXT,
  markGiftsSeen,
  saveGiftSettings,
  setShownTitle,
  TITLES,
  type EarnedTitle,
  type GiftSettings,
  type ReceivedGift,
  type TitleId,
} from '../lib/gifts';
import { haptic } from '../lib/haptics';
import { fonts } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';

const WHO: { key: GiftSettings['who_can_send']; label: string }[] = [
  { key: 'everyone', label: 'Everyone' },
  { key: 'talked', label: 'Talked to' },
  { key: 'no_one', label: 'No one' },
];

/** My titles, the gifts I've received, and who can send me gifts. */
export default function GiftsScreen() {
  const { colors } = useTheme();
  const { profile } = useAuth();
  const [titles, setTitles] = useState<EarnedTitle[]>([]);
  const [gifts, setGifts] = useState<ReceivedGift[]>([]);
  const [settings, setSettings] = useState<GiftSettings | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!profile) return;
      deliverPendingGifts().catch(() => {});
      checkMyTitles()
        .then(() => getTitles(profile.id))
        .then(setTitles, () => {});
      getReceivedGifts().then((g) => {
        setGifts(g);
        if (g.some((x) => !x.seen_at)) markGiftsSeen().catch(() => {});
      }, () => {});
      getGiftSettings().then(setSettings, () => {});
    }, [profile]),
  );

  const shown = titles.find((t) => t.shown)?.title ?? null;
  const earned = new Set(titles.map((t) => t.title));

  const pickTitle = async (t: TitleId | null) => {
    haptic.select();
    const before = titles;
    setTitles((ts) => ts.map((x) => ({ ...x, shown: x.title === t })));
    try {
      await setShownTitle(t);
    } catch (e) {
      setTitles(before);
      Alert.alert('Couldn’t change your title', e instanceof Error ? e.message : 'Try again.');
    }
  };

  const save = async (next: GiftSettings) => {
    const before = settings;
    setSettings(next);
    try {
      await saveGiftSettings(next);
    } catch (e) {
      setSettings(before);
      Alert.alert('Couldn’t save', e instanceof Error ? e.message : 'Try again.');
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="back" color={colors.text} />
        </Pressable>
        <T variant="heading">Gifts and titles</T>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 8, gap: 24, paddingBottom: 40 }}>
        <View style={{ gap: 10 }}>
          <T variant="label">Your titles</T>
          <T variant="small" muted>
            Earned by how you use Nooks Owl, never bought. Pick one to show by your name.
          </T>
          <View style={{ gap: 8 }}>
            {TITLES.map((t) => {
              const have = earned.has(t.id);
              const on = shown === t.id;
              return (
                <Pressable
                  key={t.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on, disabled: !have }}
                  disabled={!have}
                  onPress={() => pickTitle(on ? null : t.id)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    padding: 12,
                    borderRadius: 16,
                    backgroundColor: have ? '#FEF3C7' : colors.card,
                    borderWidth: on ? 2 : 1,
                    borderColor: on ? '#D97706' : have ? '#F3D9A4' : colors.border,
                    opacity: have ? 1 : 0.6,
                  }}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontFamily: fonts.displaySemi, fontSize: 17, color: have ? '#92400E' : colors.text }}>{t.name}</Text>
                    <Text style={{ fontFamily: fonts.body, fontSize: 13, color: have ? '#A16207' : colors.muted }}>{t.how}</Text>
                  </View>
                  {on ? (
                    <Text style={{ fontFamily: fonts.bodySemi, fontSize: 13, color: '#92400E' }}>Showing</Text>
                  ) : have ? (
                    <Text style={{ fontFamily: fonts.bodySemi, fontSize: 13, color: '#A16207' }}>Show</Text>
                  ) : (
                    <Icon name="lock" size={16} color={colors.muted} />
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={{ gap: 10 }}>
          <T variant="label">Gifts you’ve received</T>
          {gifts.length === 0 ? (
            <T variant="small" muted>
              None yet. After a good talk, people can send you a gift, and it shows on your profile.
            </T>
          ) : (
            <View style={{ borderRadius: 18, backgroundColor: colors.card, overflow: 'hidden' }}>
              {gifts.map((g, i) => (
                <Pressable
                  key={g.id}
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/user/[id]', params: { id: g.sender_id } })}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    padding: 12,
                    borderTopWidth: i ? 0.5 : 0,
                    borderTopColor: colors.border,
                    backgroundColor: pressed ? colors.fill : 'transparent',
                  })}
                >
                  <GiftArt gift={g.gift} size={48} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <T variant="label" numberOfLines={2}>
                      {g.sender_name} sent you a {GIFT_BY_ID[g.gift].fullName}
                    </T>
                    {g.line ? (
                      <T variant="small" muted>
                        “{LINE_TEXT[g.line]}”
                      </T>
                    ) : null}
                    <T variant="small" muted>
                      {timeAgo(g.created_at)}
                    </T>
                  </View>
                  <Avatar name={g.sender_name} path={g.sender_avatar} size={36} />
                </Pressable>
              ))}
            </View>
          )}
        </View>

        {settings ? (
          <Group title="Gift settings" footer="Free gifts only ever come from people you’ve talked to.">
            <Row
              icon="people"
              tint={TILE.orange}
              title="Who can send you gifts"
              below={<Segmented options={WHO} value={settings.who_can_send} onChange={(k) => save({ ...settings, who_can_send: k })} />}
            />
            <Row
              icon="eye"
              tint={TILE.blue}
              title="Show gifts on my profile"
              right={
                <Toggle
                  value={!settings.shelf_hidden}
                  accessibilityLabel="Show gifts on my profile"
                  onValueChange={(v) => save({ ...settings, shelf_hidden: !v })}
                />
              }
            />
          </Group>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
