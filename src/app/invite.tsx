import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Pressable, ScrollView, Share, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from '../components/icons';
import { NestIcon } from '../components/NestLogo';
import { Button, PressableScale, T } from '../components/ui';
import { redeemInvite } from '../lib/api';
import { useCredits } from '../lib/credits';
import { haptic } from '../lib/haptics';
import { fonts, withAlpha } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';

const ANDROID_LINK = 'https://play.google.com/store/apps/details?id=com.nooksowl.app';
const IOS_LINK = 'https://apps.apple.com/app/id6830164717';

function passEnds(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export default function InviteFriends() {
  const { colors } = useTheme();
  const { invite, refreshInvite, hasPass } = useCredits();
  const [friendCode, setFriendCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [enter] = useState(() => new Animated.Value(0));

  useEffect(() => {
    refreshInvite();
    Animated.spring(enter, { toValue: 1, useNativeDriver: true, speed: 10, bounciness: 6 }).start();
  }, [enter, refreshInvite]);

  const per = invite?.friends_per_pass ?? 3;
  const days = invite?.pass_days ?? 3;
  const joined = invite?.friends_joined ?? 0;
  const maxed = !!invite && invite.passes_earned >= invite.max_passes;
  const towardNext = maxed ? per : joined % per;

  const share = async () => {
    if (!invite) return;
    haptic.tap();
    await Share.share({
      message:
        `Come talk with me on Nooks Owl 🦉 Post a topic, find people who are free to talk, and call when you’re both ready.\n\n` +
        `After you sign up on Nooks Owl, enter my invite code ${invite.code} in Profile → Invite friends.\n\nAndroid: ${ANDROID_LINK}\niPhone: ${IOS_LINK}`,
    }).catch(() => {});
  };

  const useCode = async () => {
    const c = friendCode.trim();
    if (c.length !== 6) return;
    setBusy(true);
    try {
      const friend = await redeemInvite(c);
      haptic.success();
      setFriendCode('');
      await refreshInvite();
      Alert.alert('Thanks!', `You joined with ${friend}’s code. You’re helping them unlock free calls.`);
    } catch (e) {
      Alert.alert('Couldn’t use that code', e instanceof Error ? e.message : '');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="back" color={colors.text} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 18 }} keyboardShouldPersistTaps="handled">
        <Animated.View style={{ alignItems: 'center', gap: 12, opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }}>
          <View style={{ width: 112, height: 112, borderRadius: 56, backgroundColor: colors.avatarBg, alignItems: 'center', justifyContent: 'center' }}>
            <NestIcon size={86} />
          </View>
          <Text style={{ fontFamily: fonts.display, fontSize: 28, lineHeight: 33, color: colors.text, textAlign: 'center' }}>
            {`Invite ${per} friends,\nget ${days} days of free calls`}
          </Text>
          <T muted style={{ textAlign: 'center' }}>Unlimited call minutes. Friends get the app free, as always.</T>
        </Animated.View>

        {!invite ? (
          <ActivityIndicator color={colors.accent} style={{ marginTop: 20 }} />
        ) : (
          <>
            {hasPass ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 20, backgroundColor: colors.accent }}>
                <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: withAlpha(colors.onAccent, 0.18), alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="phone" size={22} color={colors.onAccent} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontFamily: fonts.bodyBold, fontSize: 16, color: colors.onAccent }}>Free calls are on</Text>
                  <Text style={{ fontFamily: fonts.body, fontSize: 14, color: colors.onAccent, opacity: 0.9 }}>
                    Unlimited calls · until {passEnds(invite.pass_until!)}
                  </Text>
                </View>
              </View>
            ) : null}

            {/* Progress toward the next pass: one egg per friend. */}
            <View style={{ padding: 18, borderRadius: 22, backgroundColor: colors.card, gap: 14 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 18 }}>
                {Array.from({ length: per }, (_, i) => {
                  const on = i < towardNext;
                  return (
                    <View key={i} style={{ alignItems: 'center', gap: 6 }}>
                      <View
                        style={{
                          width: 46, height: 58, borderRadius: 23,
                          backgroundColor: on ? '#7FB8E8' : colors.fill,
                          borderWidth: on ? 0 : 1.5, borderStyle: 'dashed', borderColor: colors.border2,
                          alignItems: 'center', justifyContent: 'center',
                        }}
                      >
                        {on ? <Icon name="check" size={22} color="#FFFFFF" /> : null}
                      </View>
                      <T variant="small" muted>Friend {i + 1}</T>
                    </View>
                  );
                })}
              </View>
              <T style={{ textAlign: 'center' }}>
                {maxed
                  ? `You’ve earned the most passes. Thank you for spreading the word!`
                  : towardNext === 0
                    ? `Share your code. When ${per} friends join with it, you get ${days} days of free calls.`
                    : `${towardNext} of ${per} friends joined. ${per - towardNext} more to unlock free calls!`}
              </T>
              {joined > 0 ? <T variant="small" muted style={{ textAlign: 'center' }}>{joined} {joined === 1 ? 'friend has' : 'friends have'} joined with your code so far.</T> : null}
            </View>

            {/* My code */}
            <View style={{ alignItems: 'center', gap: 10 }}>
              <T variant="caps" muted>Your invite code</T>
              <PressableScale accessibilityRole="button" accessibilityLabel={`Your invite code ${invite.code.split('').join(' ')}. Tap to share.`} onPress={share} style={{ paddingHorizontal: 26, paddingVertical: 14, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.accent }}>
                <Text style={{ fontFamily: fonts.display, fontSize: 32, letterSpacing: 8, color: colors.text }}>{invite.code}</Text>
              </PressableScale>
            </View>
            <Button title="Share my invite" icon={<Icon name="message" size={18} color={colors.onAccent} />} onPress={share} />
            <T variant="small" muted style={{ textAlign: 'center' }}>
              Friends enter your code when they set up their profile, or here in their first week.
            </T>

            {invite.can_redeem ? (
              <View style={{ padding: 16, borderRadius: 20, backgroundColor: colors.card, gap: 10 }}>
                <T variant="label">Got a friend’s code?</T>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    value={friendCode}
                    onChangeText={(v) => setFriendCode(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                    placeholder="ABC234"
                    placeholderTextColor={colors.muted}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    style={{ flex: 1, minHeight: 46, borderRadius: 14, paddingHorizontal: 14, backgroundColor: colors.bg, fontFamily: fonts.bodySemi, fontSize: 16, letterSpacing: 3, color: colors.text }}
                    onSubmitEditing={useCode}
                  />
                  <Button kind="secondary" title={busy ? '…' : 'Use'} onPress={useCode} disabled={busy || friendCode.length !== 6} />
                </View>
              </View>
            ) : invite.invited_by ? (
              <T variant="small" muted style={{ textAlign: 'center' }}>You joined with {invite.invited_by}’s code. 🦉</T>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
