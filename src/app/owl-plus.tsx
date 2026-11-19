import { router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../components/icons';
import { OwlPlusMark } from '../components/OwlPlusMark';
import { Button, T } from '../components/ui';
import { useCredits } from '../lib/credits';
import { fonts } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';

const FEATURES: { icon: IconName; title: string; body: string }[] = [
  { icon: 'eye', title: 'See who visited you', body: 'Everyone who looked at your profile in the last 30 days.' },
  { icon: 'lock', title: 'Incognito', body: 'Hide from People and browse profiles without being seen. You can still message and send call requests.' },
  { icon: 'filter', title: 'Filter by age', body: 'Find people in the age range you want to talk to.' },
  { icon: 'close', title: 'No ads', body: 'No ads after calls.' },
];

/** What Owl Plus, the premium tier, includes. */
export default function OwlPlus() {
  const { colors } = useTheme();
  const { hasPlus } = useCredits();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="back" color={colors.text} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 20 }}>
        <View style={{ alignItems: 'center', gap: 12 }}>
          <OwlPlusMark size={72} />
          <Text style={{ fontFamily: fonts.display, fontSize: 30, color: colors.text, textAlign: 'center' }}>Owl Plus</Text>
          <T muted style={{ textAlign: 'center' }}>
            {hasPlus ? 'Owl Plus is on. Thanks for supporting Nooks Owl!' : 'More ways to find the right people to talk to.'}
          </T>
        </View>

        <View style={{ gap: 10 }}>
          {FEATURES.map((f) => (
            <View key={f.title} style={{ flexDirection: 'row', gap: 14, padding: 16, borderRadius: 18, backgroundColor: colors.card }}>
              <Icon name={f.icon} size={22} color={colors.accentText} />
              <View style={{ flex: 1, gap: 2 }}>
                <T variant="label">{f.title}</T>
                <T variant="small" muted>{f.body}</T>
              </View>
            </View>
          ))}
        </View>

        {hasPlus ? null : (
          <View style={{ gap: 12 }}>
            <View style={{ padding: 16, borderRadius: 18, backgroundColor: colors.noticeBg }}>
              <T style={{ color: colors.noticeFg, textAlign: 'center' }}>Owl Plus is coming soon.</T>
            </View>
            <Button kind="secondary" title="Invite friends for free calls" onPress={() => router.push('/invite')} />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
