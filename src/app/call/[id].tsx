import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { interstitialAdUnitId, markFullScreenAdShown, shouldShowAfterCallAd, useInterstitialAd } from '../../lib/ads';
import { Alert, Animated, Easing, Pressable, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NightSky, NIGHT } from '../../components/NightSky';
import { haptic } from '../../lib/haptics';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../../components/icons';
import { Avatar, Button, PressableScale, T } from '../../components/ui';
import { activateConversationWith, getCall, getProfile, isFriend, rateCall, report, setCallStatus } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { clock } from '../../lib/format';
import { dialerOf, type Call, type Profile } from '../../lib/types';
import { useCredits } from '../../lib/credits';
import { useAgoraCall } from '../../lib/useAgoraCall';
import { useRealtime } from '../../lib/useRealtime';
import { fonts, OWL_YELLOW } from '../../theme/colors';
import { playSound } from '../../lib/sounds';

const PROMPTS = [
  'What’s the best thing that happened to you this week?',
  'What’s a place you’d love to visit, and why?',
  'What are you really good at that most people don’t know?',
  'What’s a small thing that always makes your day better?',
  'What did you want to be when you were a kid?',
  'What’s a song you can’t stop listening to lately?',
];

const RING_TIMEOUT_MS = 45000;

export default function CallScreen() {
  const { session } = useAuth();
  const me = session?.user.id;
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const [call, setCall] = useState<Call | null>(null);
  const [other, setOther] = useState<Profile | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [prompt, setPrompt] = useState(0);
  const [endedHere, setEndedHere] = useState(false);
  // The call is over once either side ends it.
  const phase: 'live' | 'after' = endedHere || call?.status === 'ended' ? 'after' : 'live';
  const [rating, setRating] = useState(0);

  useEffect(() => {
    if (!id || !me) return;
    getCall(id).then(async (c) => {
      if (!c) return;
      setCall(c);
      setOther(await getProfile(c.caller_id === me ? c.callee_id : c.caller_id));
    });
  }, [id, me]);

  useRealtime(
    `call-${id}`,
    [{ table: 'calls', event: 'UPDATE', filter: `id=eq.${id}` }],
    (p) => setCall(p.new as Call),
    !!id,
  );

  const finish = useCallback(async () => {
    if (!id) return;
    setEndedHere(true);
    await setCallStatus(id, 'ended').catch(() => {});
  }, [id]);

  const accepted = call?.status === 'accepted';
  const agora = useAgoraCall(id, accepted && phase === 'live', finish);
  const { refresh: refreshCredits, openSheet, credits, hasPlus } = useCredits();
  const isCaller = !!call && call.caller_id === me;
  // Friends call each other for free, so no minutes line after the call.
  const [friendCall, setFriendCall] = useState(false);
  useEffect(() => {
    if (!other) return;
    isFriend(other.id)
      .then(setFriendCall)
      .catch(() => {});
  }, [other]);
  // The one waiting for the other to pick up.
  const isDialer = !!call && dialerOf(call) === me;

  // Minutes left on this call (the caller's minutes when it started).
  const remaining =
    agora.secondsLeft == null ? null : agora.secondsLeft - (agora.connectedAt ? (now - agora.connectedAt) / 1000 : 0);

  // Out of minutes: end the call (the server-issued token expires at the same time).
  useEffect(() => {
    // Ending the call is a one-off reaction to the clock reaching zero.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (phase === 'live' && agora.state === 'connected' && remaining != null && remaining <= 0) finish();
  }, [agora.state, finish, phase, remaining]);

  // A soft chime when the other person's voice comes through.
  useEffect(() => {
    if (agora.state === 'connected') playSound('connect');
  }, [agora.state]);

  // Show the updated balance after the call.
  useEffect(() => {
    if (phase === 'after') refreshCredits();
  }, [phase, refreshCredits]);

  // React to the other person declining, missing or ending the call.
  useEffect(() => {
    if (!call || phase !== 'live') return;
    if (call.status === 'declined' || call.status === 'missed') {
      Alert.alert(call.status === 'declined' ? 'Call declined' : 'No answer', `${other?.username ?? name ?? 'They'} couldn’t talk right now.`);
      router.back();
    }
  }, [call, phase, other, name]);

  // Stop ringing after a while if nobody answers.
  useEffect(() => {
    if (!call || call.status !== 'ringing' || dialerOf(call) !== me) return;
    const left = RING_TIMEOUT_MS - (Date.now() - new Date(call.created_at).getTime());
    const t = setTimeout(() => setCallStatus(call.id, 'missed').catch(() => {}), Math.max(0, left));
    return () => clearTimeout(t);
  }, [call, me]);

  // The clock stops when the call ends, so "You talked for" stays put.
  useEffect(() => {
    if (phase === 'after') return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [phase]);

  // After a real conversation, show one full-screen ad as the person leaves.
  const talkedSeconds = agora.connectedAt ? (now - agora.connectedAt) / 1000 : 0;
  const [adEligible, setAdEligible] = useState<boolean | null>(null);
  useEffect(() => {
    // Decided once, when the call ends.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (phase === 'after' && adEligible === null) setAdEligible(!hasPlus && shouldShowAfterCallAd(talkedSeconds));
  }, [phase, adEligible, talkedSeconds, hasPlus]);
  const afterAd = useInterstitialAd({ adUnitId: interstitialAdUnitId(), autoLoad: phase === 'after' && adEligible === true });
  const pendingLeave = useRef<null | (() => void)>(null);
  useEffect(() => {
    if (!pendingLeave.current) return;
    if (afterAd.status === 'closed' || afterAd.status === 'error' || afterAd.status === 'no-fill') {
      const go = pendingLeave.current;
      pendingLeave.current = null;
      go();
    }
  }, [afterAd.status]);
  const leave = (go: () => void) => {
    if (adEligible && afterAd.status === 'loaded') {
      pendingLeave.current = go;
      markFullScreenAdShown();
      afterAd.show();
    } else {
      go();
    }
  };

  const hangUp = async () => {
    if (!call) return router.back();
    if (call.status === 'ringing') {
      await setCallStatus(call.id, dialerOf(call) === me ? 'missed' : 'declined').catch(() => {});
      return router.back();
    }
    finish();
  };

  const displayName = other?.username ?? name ?? '';

  if (phase === 'after') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: NIGHT.top, padding: 24, gap: 24, justifyContent: 'center' }}>
        <StatusBar style="light" />
        <NightSky moon />
        <View style={{ alignItems: 'center', gap: 12 }}>
          <Avatar name={displayName} path={other?.avatar_path} size={96} />
          <T variant="title" style={{ textAlign: 'center', color: NIGHT.text }}>Call ended</T>
          {agora.connectedAt ? <T style={{ color: NIGHT.muted }}>You talked for {clock((now - agora.connectedAt) / 1000)}</T> : null}
          {isCaller && friendCall ? (
            <T variant="small" style={{ color: OWL_YELLOW }}>Free call with a friend</T>
          ) : isCaller && credits ? (
            <Pressable accessibilityRole="button" onPress={() => openSheet()}>
              <T variant="small" style={{ color: OWL_YELLOW }}>
                {Math.floor(credits.total_seconds / 60)} call minutes left · Get more
              </T>
            </Pressable>
          ) : null}
        </View>

        <View style={{ gap: 10, alignItems: 'center' }}>
          <T variant="label" style={{ color: NIGHT.text }}>How was the call?</T>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable
                key={n}
                accessibilityRole="button"
                accessibilityLabel={`${n} out of 5`}
                onPress={() => {
                  haptic.select();
                  setRating(n);
                  if (call) rateCall(call, n).catch(() => {});
                }}
                style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ fontSize: 34, color: n <= rating ? OWL_YELLOW : 'rgba(255,255,255,0.22)' }}>★</Text>
              </Pressable>
            ))}
          </View>
          <T variant="small" style={{ color: NIGHT.muted, textAlign: 'center' }}>
            {rating === 5 ? 'Thanks! 5-star calls earn them free minutes.' : 'Rating 5 stars earns them free call minutes.'}
          </T>
        </View>

        <View style={{ gap: 10 }}>
          <T variant="label" style={{ textAlign: 'center', color: NIGHT.text }}>Stay in touch with {displayName}?</T>
          <Button
            title="Yes, save to Inbox"
            onPress={async () => {
              if (!other) return;
              try {
                const conv = await activateConversationWith(other.id);
                leave(() => router.replace({ pathname: '/chat/[id]', params: { id: conv.id } }));
              } catch (e) {
                Alert.alert('Could not save', e instanceof Error ? e.message : '');
              }
            }}
          />
          <Button kind="secondary" title="No thanks" onPress={() => leave(() => router.replace('/(tabs)'))} style={{ backgroundColor: NIGHT.glass }} color={NIGHT.text} />
          <Button
            kind="ghost"
            color={NIGHT.muted}
            title="Report this call"
            onPress={() =>
              other &&
              report({ userId: other.id, callId: call?.id }, 'Reported after a call')
                .then(() => Alert.alert('Thanks', 'Our team will review this call.'))
                .catch(() => {})
            }
          />
        </View>
      </SafeAreaView>
    );
  }

  const status =
    agora.error ??
    (call?.status === 'ringing'
      ? isDialer
        ? 'Ringing…'
        : 'Connecting…'
      : agora.state === 'connected' && agora.connectedAt
        ? clock((now - agora.connectedAt) / 1000)
        : 'Connecting…');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: NIGHT.top, paddingHorizontal: 24, paddingBottom: 24 }}>
      <StatusBar style="light" />
      <NightSky glow />
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingTop: 8 }}>
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            other &&
            report({ userId: other.id, callId: call?.id }, 'Reported during a call')
              .then(() => Alert.alert('Reported', 'Thanks. You can end the call at any time.'))
              .catch(() => {})
          }
          style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 999, backgroundColor: NIGHT.glass, flexDirection: 'row', alignItems: 'center', gap: 6 }}
        >
          <Icon name="flag" size={15} color={NIGHT.muted} />
          <T variant="small" style={{ color: NIGHT.muted }}>Report</T>
        </Pressable>
      </View>

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <SpeakingAvatar name={displayName} path={other?.avatar_path} level={agora.state === 'connected' ? agora.remoteLevel : 0} ringing={agora.state !== 'connected'} />
        <Text style={{ fontFamily: fonts.display, fontSize: 32, color: NIGHT.text, marginTop: 10 }}>{displayName}</Text>
        {other?.languages.length ? <T style={{ color: NIGHT.muted }}>Speaks {other.languages.join(', ')}</T> : null}
        <Text
          accessibilityLiveRegion="polite"
          style={{ fontFamily: fonts.body, fontSize: agora.state === 'connected' ? 40 : 20, letterSpacing: agora.state === 'connected' ? 2 : 0.3, color: agora.state === 'connected' && !agora.error ? OWL_YELLOW : NIGHT.text, fontVariant: ['tabular-nums'], opacity: 0.95 }}
        >
          {status}
        </Text>
        {remaining != null && agora.state === 'connected' && remaining <= 120 ? (
          <View accessibilityLiveRegion="polite" style={{ alignSelf: 'stretch', padding: 12, borderRadius: 16, backgroundColor: 'rgba(251,191,36,0.16)' }}>
            <T variant="small" style={{ color: '#FDE68A', textAlign: 'center' }}>
              {isCaller
                ? `${clock(remaining)} of call time left. Watch an ad after the call to get more minutes.`
                : `This call can last ${clock(remaining)} more.`}
            </T>
          </View>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityHint="Shows another conversation starter"
          onPress={() => {
            haptic.tap();
            setPrompt((p) => (p + 1) % PROMPTS.length);
          }}
          style={{ alignSelf: 'stretch', padding: 16, borderRadius: 22, backgroundColor: NIGHT.glass, gap: 6, marginTop: 8 }}
        >
          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase', color: NIGHT.muted }}>Stuck? Try asking</Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: NIGHT.text }}>{PROMPTS[prompt]}</Text>
        </Pressable>
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
        <CallButton label={agora.muted ? 'Unmute' : 'Mute'} icon={agora.muted ? 'micOff' : 'mic'} on={agora.muted} onPress={agora.toggleMute} />
        <CallButton label="Speaker" icon="speaker" on={agora.speaker} onPress={agora.toggleSpeaker} />
        <CallButton label="End" icon="hangup" danger onPress={hangUp} />
      </View>
    </SafeAreaView>
  );
}

/** The other person's photo with a soft glow that swells while they talk (and breathes while ringing). */
function SpeakingAvatar({ name, path, level, ringing }: { name: string; path?: string | null; level: number; ringing: boolean }) {
  const [glow] = useState(() => new Animated.Value(0));
  const [breath] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.spring(glow, { toValue: level, useNativeDriver: true, speed: 14, bounciness: 4 }).start();
  }, [glow, level]);
  useEffect(() => {
    if (!ringing) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(breath, { toValue: 0, duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [breath, ringing]);
  const pulse = ringing ? breath : glow;
  return (
    <View style={{ width: 230, height: 230, alignItems: 'center', justifyContent: 'center' }}>
      {[1, 0].map((i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute', width: 170, height: 170, borderRadius: 85,
            backgroundColor: i ? 'rgba(244,196,48,0.26)' : 'rgba(167,139,250,0.30)',
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [i ? 0.15 : 0.25, i ? 0.7 : 0.9] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1.02, i ? 1.38 : 1.2] }) }],
          }}
        />
      ))}
      <View style={{ padding: 5, borderRadius: 85, backgroundColor: 'rgba(255,255,255,0.18)' }}>
        <Avatar name={name} path={path} size={150} />
      </View>
    </View>
  );
}

function CallButton({ label, icon, onPress, on, danger }: { label: string; icon: IconName; onPress: () => void; on?: boolean; danger?: boolean }) {
  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: !!on }}
        onPress={onPress}
        feedback={danger ? 'swipe' : 'select'}
        scaleTo={0.9}
        style={{
          width: 72,
          height: 72,
          borderRadius: 36,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: danger ? '#FF3B30' : on ? NIGHT.glassOn : NIGHT.glass,
        }}
      >
        <Icon name={icon} size={28} color={danger ? '#FFFFFF' : on ? '#111735' : '#FFFFFF'} />
      </PressableScale>
      <Text style={{ fontFamily: fonts.body, fontSize: 13, color: NIGHT.muted }}>{label}</Text>
    </View>
  );
}
