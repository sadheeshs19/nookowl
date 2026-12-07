import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Easing, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../components/icons';
import { NooksPlusWordmark } from '../components/NooksPlus';
import { Button, T } from '../components/ui';
import { track } from '../lib/analytics';
import { useCredits } from '../lib/credits';
import { useReduceMotion } from '../lib/useReduceMotion';
import { haptic } from '../lib/haptics';
import { buyPlan, getPlusPlans, manageSubscription, PURCHASES_AVAILABLE, restorePlus, type PlusPlan } from '../lib/purchases';
import { fonts } from '../theme/colors';
import { DarkTheme, useTheme } from '../theme/ThemeProvider';

const FEATURES: { icon: IconName; title: string; body: string }[] = [
  { icon: 'phone', title: 'Unlimited calls', body: 'Call as much as you like. No minutes to count, no ads to watch.' },
  { icon: 'message', title: 'Message before calling', body: 'Say hi to anyone in People before you call. Everyone else can chat after a call.' },
  { icon: 'eye', title: 'See who visited you', body: 'Everyone who looked at your profile in the last 30 days.' },
  { icon: 'lock', title: 'Incognito', body: 'Hide from People and browse profiles without being seen. You can still message and send call requests.' },
  { icon: 'filter', title: 'Filter by gender and age', body: 'Choose who you see in People. It never overrides who people allow to reach them.' },
  { icon: 'close', title: 'No ads', body: 'No ads after calls.' },
];

/** One perk: a gold icon tile and its text. Rows slide up one after another as the screen opens. */
function FeatureRow({ feature, index }: { feature: (typeof FEATURES)[number]; index: number }) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const enter = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) return;
    Animated.timing(enter, {
      toValue: 1, duration: 420, delay: 350 + index * 90, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    }).start();
  }, [enter, index, reduceMotion]);
  return (
    <Animated.View
      style={{
        flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 18, backgroundColor: colors.card,
        opacity: enter,
        transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
      }}
    >
      <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: '#FDE9B5', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={feature.icon} size={21} color="#92400E" />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="label">{feature.title}</T>
        <T variant="small" muted>{feature.body}</T>
      </View>
    </Animated.View>
  );
}

/** What Nooks Plus, the premium tier, includes. */
export default function OwlPlus() {
  const { colors, isDark } = useTheme();
  const { hasPlus, plusUntil, refreshInvite } = useCredits();
  const [plans, setPlans] = useState<PlusPlan[] | null>(null);
  const [chosen, setChosen] = useState<PlusPlan | null>(null);
  const [busy, setBusy] = useState(false);
  // Where the person came from (a fixed label like "people_chat"), for analytics.
  const { from } = useLocalSearchParams<{ from?: string }>();
  const sentShown = useRef(false);
  useEffect(() => {
    if (hasPlus || sentShown.current) return;
    sentShown.current = true;
    track('paywall_shown', { from: from ?? 'other' });
  }, [hasPlus, from]);

  const loadPlans = useCallback(async () => {
    setPlans(null);
    try {
      const list = await getPlusPlans();
      setPlans(list);
      // Yearly is listed first and picked by default.
      setChosen(list[0] ?? null);
    } catch {
      setPlans([]);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (PURCHASES_AVAILABLE && !hasPlus) loadPlans();
  }, [hasPlus, loadPlans]);

  const buy = async () => {
    if (!chosen) return;
    setBusy(true);
    try {
      if (await buyPlan(chosen)) {
        await refreshInvite();
        haptic.success();
        Alert.alert('Welcome to Nooks Plus', 'Everything is unlocked. Thanks for supporting Nooks Owl!');
      }
    } catch (e) {
      Alert.alert('Could not complete the purchase', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    setBusy(true);
    try {
      await restorePlus();
      await refreshInvite();
    } catch (e) {
      Alert.alert('Could not restore', e instanceof Error ? e.message : 'Please try again.');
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
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 20 }}>
        {/* In light mode the wordmark sits on a black panel, so the hologram glows like it does in dark mode. */}
        <View
          style={
            isDark
              ? { alignItems: 'center', gap: 12 }
              : { alignItems: 'center', gap: 12, backgroundColor: '#000000', borderRadius: 24, paddingVertical: 28, paddingHorizontal: 20 }
          }
        >
          <DarkTheme>
            <NooksPlusWordmark size={52} animated />
            <T muted style={{ textAlign: 'center' }}>
              {hasPlus ? 'Nooks Plus is on. Thanks for supporting Nooks Owl!' : 'More ways to find the right people to talk to.'}
            </T>
          </DarkTheme>
        </View>

        <View style={{ gap: 10 }}>
          {FEATURES.map((f, i) => (
            <FeatureRow key={f.title} feature={f} index={i} />
          ))}
        </View>

        {hasPlus ? (
          <View style={{ gap: 12 }}>
            {plusUntil ? (
              <T muted style={{ textAlign: 'center' }}>
                {plusUntil.startsWith('9999') ? 'Yours for good.' : `Renews or ends on ${formatDate(plusUntil)}.`}
              </T>
            ) : null}
            <Button kind="secondary" title="Manage subscription" onPress={manageSubscription} />
          </View>
        ) : !PURCHASES_AVAILABLE ? (
          <View style={{ gap: 12 }}>
            <View style={{ padding: 16, borderRadius: 18, backgroundColor: colors.noticeBg }}>
              <T style={{ color: colors.noticeFg, textAlign: 'center' }}>Nooks Plus is coming soon. Update the app to get it when it’s ready.</T>
            </View>
            <Button kind="secondary" title="Invite friends for free calls" onPress={() => router.push('/invite')} />
          </View>
        ) : plans === null ? (
          <ActivityIndicator color={colors.accent} />
        ) : plans.length === 0 ? (
          <View style={{ gap: 12 }}>
            <T muted style={{ textAlign: 'center' }}>Nooks Plus isn’t available right now. Please try again later.</T>
            <Button kind="secondary" title="Try again" onPress={loadPlans} />
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {plans.map((plan) => {
              const selected = chosen?.kind === plan.kind;
              const saving = plan.kind === 'yearly' ? yearlySaving(plans) : null;
              return (
                <Pressable
                  key={plan.kind}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${plan.kind === 'yearly' ? 'Yearly' : 'Monthly'}, ${plan.trialDays ? `${plan.trialDays} days free, then ` : ''}${plan.price}${saving ? `, save ${saving}%` : ''}`}
                  onPress={() => {
                    if (chosen?.kind !== plan.kind) track('plan_selected', { plan: plan.kind });
                    setChosen(plan);
                  }}
                  style={{
                    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 18,
                    backgroundColor: colors.card, borderWidth: selected ? 2 : 0.5, borderColor: selected ? colors.accent : colors.border,
                  }}
                >
                  <View
                    style={{
                      width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: selected ? colors.accent : colors.border2,
                      alignItems: 'center', justifyContent: 'center',
                    }}
                  >
                    {selected ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }} /> : null}
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <T variant="label">{plan.kind === 'yearly' ? 'Yearly' : 'Monthly'}</T>
                      {saving ? (
                        <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: colors.accent }}>
                          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 12, color: colors.onAccent }}>Save {saving}%</Text>
                        </View>
                      ) : null}
                    </View>
                    {plan.trialDays ? (
                      <T variant="small" style={{ color: colors.accentText }}>{plan.trialDays} days free, then {plan.price}{plan.kind === 'yearly' ? ' a year' : ' a month'}</T>
                    ) : plan.perMonth && plan.kind === 'yearly' ? (
                      <T variant="small" muted>{plan.perMonth} a month</T>
                    ) : null}
                  </View>
                  <T variant="label">
                    {plan.price}
                    <T variant="small" muted>{plan.kind === 'yearly' ? ' / year' : ' / month'}</T>
                  </T>
                </Pressable>
              );
            })}
            <Button
              title={chosen?.trialDays ? `Start ${chosen.trialDays}-day free trial` : 'Get Nooks Plus'}
              onPress={buy}
              loading={busy}
              disabled={!chosen}
            />
            <T variant="small" muted style={{ textAlign: 'center' }}>
              {chosen ? termsLine(chosen) : ''}
            </T>
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 20 }}>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={restore}>
                <T variant="small" style={{ color: colors.accentText }}>Restore purchases</T>
              </Pressable>
              <Pressable accessibilityRole="link" hitSlop={8} onPress={() => Linking.openURL('https://nooksowl.com/terms')}>
                <T variant="small" style={{ color: colors.accentText }}>Terms</T>
              </Pressable>
              <Pressable accessibilityRole="link" hitSlop={8} onPress={() => Linking.openURL('https://nooksowl.com/privacy')}>
                <T variant="small" style={{ color: colors.accentText }}>Privacy</T>
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/** What they'll be charged and when, as the stores require next to the buy button. */
function termsLine(plan: PlusPlan) {
  const every = plan.kind === 'yearly' ? 'year' : 'month';
  const store = Platform.OS === 'ios' ? 'the App Store' : 'Google Play';
  if (plan.trialDays) {
    return `Free for ${plan.trialDays} days, then ${plan.price} every ${every} until you cancel. You won’t be charged if you cancel in ${store} at least 24 hours before the trial ends. Renews automatically.`;
  }
  return `${plan.price} every ${every} until you cancel. Renews automatically; cancel any time in ${store} at least 24 hours before it renews.`;
}

/** How much cheaper a year is than 12 months, as a whole percentage (null if not cheaper). */
function yearlySaving(plans: PlusPlan[]) {
  const yearly = plans.find((p) => p.kind === 'yearly')?.pkg.product.price;
  const monthly = plans.find((p) => p.kind === 'monthly')?.pkg.product.price;
  if (!yearly || !monthly) return null;
  const pct = Math.round((1 - yearly / (monthly * 12)) * 100);
  return pct > 0 ? pct : null;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
