import { router } from 'expo-router';
import { Image, View } from 'react-native';
import { giftType } from '../lib/gifts';
import type { Message } from '../lib/types';
import { useTheme } from '../theme/ThemeProvider';
import { Button, T } from './ui';

/** A gift in a chat. The person who got it can open it to show it on their profile. */
export function GiftBubble({ message, mine, otherName }: { message: Message; mine: boolean; otherName: string }) {
  const { colors } = useTheme();
  const type = giftType(message.gift);
  return (
    <View
      style={{
        alignSelf: mine ? 'flex-end' : 'flex-start', width: 256, padding: 16, alignItems: 'center',
        borderRadius: 22, borderBottomRightRadius: mine ? 6 : 22, borderBottomLeftRadius: mine ? 22 : 6,
        backgroundColor: colors.noticeBg,
      }}
    >
      {type ? <Image source={type.image} resizeMode="contain" accessible={false} style={{ width: 160, height: 160 }} /> : null}
      <T variant="topic" style={{ marginTop: 10, textAlign: 'center', color: colors.text }}>{type?.name ?? 'A gift'}</T>
      <T variant="small" style={{ textAlign: 'center', color: colors.noticeFg }}>{mine ? `You gave this to ${otherName}` : `From ${otherName}`}</T>
      {message.gift_note ? <T style={{ marginTop: 6, textAlign: 'center', color: colors.text }}>{message.gift_note}</T> : null}
      {!mine && type && message.gift_id ? (
        <Button
          title="Open"
          color={colors.chipOnFg}
          onPress={() => router.push({ pathname: '/gift/[id]', params: { id: message.gift_id! } })}
          style={{ marginTop: 12, minHeight: 44, borderRadius: 22, alignSelf: 'stretch', backgroundColor: colors.chipOnBg }}
        />
      ) : null}
    </View>
  );
}
