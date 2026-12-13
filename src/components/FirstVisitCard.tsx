import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { setOpenToCalls } from '../lib/api';
import { useAuth } from '../lib/auth';
import { cardEdge, fonts } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from './icons';
import { Toggle } from './ui';

/** Set at the end of sign-up (the date it was set), so only brand-new accounts see the card. */
export const FIRST_VISIT_KEY = 'tip.firstVisit';
/** The card stops showing on its own this many days after sign-up, even if it was never closed. */
const SHOW_FOR_DAYS = 7;

/** Called when sign-up finishes. */
export function markFirstVisit() {
  return AsyncStorage.setItem(FIRST_VISIT_KEY, new Date().toISOString()).catch(() => {});
}

const STEPS: [string, string][] = [
  ['Say what you’d like to talk about', 'Post a topic, or just say hello'],
  ['Open People and tap Talk', 'on someone you’d like to chat with'],
  ['If they say yes, we ring you both', 'Your call starts right away'],
];

/**
 * The welcome card at the top of Topics for someone who has just signed up: what the app is for,
 * how a call happens, the Open to calls switch, and one button to People.
 */
export function FirstVisitCard() {
  const { colors } = useTheme();
  const { profile, refreshProfile } = useAuth();
  const [show, setShow] = useState(false);
  // While a change is being saved, the switch shows the new value; otherwise it shows the profile's.
  const [pending, setPending] = useState<boolean | null>(null);
  const open = pending ?? profile?.open_to_calls ?? false;

  useEffect(() => {
    AsyncStorage.getItem(FIRST_VISIT_KEY)
      .then((v) => {
        if (!v) return;
        const days = (Date.now() - new Date(v).getTime()) / 86400000;
        if (days >= 0 && days < SHOW_FOR_DAYS) setShow(true);
        else AsyncStorage.removeItem(FIRST_VISIT_KEY).catch(() => {});
      })
      .catch(() => {});
  }, []);

  if (!show) return null;

  const close = () => {
    setShow(false);
    AsyncStorage.removeItem(FIRST_VISIT_KEY).catch(() => {});
  };

  const toggleOpen = async (v: boolean) => {
    setPending(v);
    try {
      await setOpenToCalls(v);
      await refreshProfile();
    } catch (e) {
      Alert.alert('Could not update', e instanceof Error ? e.message : '');
    } finally {
      setPending(null);
    }
  };

  const first = profile?.username;

  return (
    <View style={{ borderRadius: 22, padding: 16, gap: 14, backgroundColor: colors.noticeBg, ...cardEdge(colors) }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={{ fontFamily: fonts.display, fontSize: 21, letterSpacing: -0.3, color: colors.text }}>
            {first ? `New here, ${first}?` : 'New here?'}
          </Text>
          <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 19, color: colors.muted }}>
            Nooks Owl is for talking to new people by voice.
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close the welcome card"
          onPress={close}
          hitSlop={10}
          style={{ width: 32, height: 32, marginRight: -6, marginTop: -6, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="close" size={18} color={colors.muted} />
        </Pressable>
      </View>

      <View style={{ gap: 12 }}>
        {STEPS.map(([title, sub], i) => (
          <View key={title} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: colors.call, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: colors.onCall }}>{i + 1}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.text }}>{title}</Text>
              <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.muted }}>{sub}</Text>
            </View>
          </View>
        ))}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, paddingLeft: 14, paddingRight: 6, paddingVertical: 8, backgroundColor: colors.card }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 14, color: colors.text }}>Let people ask me to talk</Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 12, color: colors.muted }}>You can change this in Profile</Text>
        </View>
        <Toggle accessibilityLabel="Let people ask me to talk" value={open} onValueChange={toggleOpen} onColor={colors.online} />
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Find someone to talk to"
        onPress={() => router.navigate('/(tabs)/people')}
        style={({ pressed }) => ({
          minHeight: 48, borderRadius: 24, backgroundColor: colors.call, opacity: pressed ? 0.85 : 1,
          flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
        })}
      >
        <Icon name="phone" size={19} color={colors.onCall} />
        <Text style={{ fontFamily: fonts.bodySemi, fontSize: 16, color: colors.onCall }}>Find someone to talk to</Text>
      </Pressable>
    </View>
  );
}
