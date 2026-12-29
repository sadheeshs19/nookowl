import { router, useLocalSearchParams } from 'expo-router';
import { CallPrompt } from '../../components/CallPrompt';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  interstitialAdUnitId,
  markFullScreenAdShown,
  shouldPreloadAfterCallAd,
  shouldShowAfterCallAd,
  useAdsState,
  useInterstitialAd,
  useShowWatchdog,
} from '../../lib/ads';
import { Alert, Animated, Easing, Pressable, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NightSky, NIGHT } from '../../components/NightSky';
import { haptic } from '../../lib/haptics';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../../components/icons';
import { Avatar, Button, PressableScale, T } from '../../components/ui';
import { track } from '../../lib/analytics';
import { activateConversationWith, getCall, getProfile, isFriend, rateCall, report, setCallStatus } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { clock } from '../../lib/format';
import { dialerOf, type Call, type Profile } from '../../lib/types';
import { useCredits } from '../../lib/credits';
import { useAgoraCall } from '../../lib/useAgoraCall';
import { useRealtime } from '../../lib/useRealtime';
import { fonts } from '../../theme/colors';
import { playSound } from '../../lib/sounds';


const RING_TIMEOUT_MS = 45000;

export default function CallScreen() {
  const { session } = useAuth();
  const me = session?.user.id;
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const [call, setCall] = useState<Call | null>(null);
  const [other, setOther] = useState<Profile | null>(null);
  const [now, setNow] = useState(() => Date.now());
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

  // Analytics: once when the voices connect, once when the call ends (only seconds, no names or ids).
  const role = isCaller ? 'caller' : 'callee';
  const sentConnected = useRef(false);
  useEffect(() => {
    if (agora.state !== 'connected' || sentConnected.current) return;
    sentConnected.current = true;
    track('call_connected', { role });
  }, [agora.state, role]);
  const sentEnded = useRef(false);
  useEffect(() => {
    if (phase !== 'after' || sentEnded.current) return;
    sentEnded.current = true;
    track('call_ended', {
      role,
      connected: !!agora.connectedAt,
      seconds: agora.connectedAt ? Math.round((Date.now() - agora.connectedAt) / 1000) : 0,
    });
  }, [phase, role, agora.connectedAt]);

  // Show the updated balance after the call.
  useEffect(() => {
    if (phase === 'after') refreshCredits();
  }, [phase, refreshCredits]);

  // React to the other person declining, missing or ending the call.
  useEffect(() => {
    if (!call || phase !== 'live') return;
    if (call.status === 'declined' || call.status === 'missed') {
      track('call_unanswered', { role: call.caller_id === me ? 'caller' : 'callee', outcome: call.status });
      Alert.alert(call.status === 'declined' ? 'Call declined' : 'No answer', `${other?.username ?? name ?? 'They'} couldn’t talk right now.`);
      router.back();
    }
  }, [call, phase, other, name, me]);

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
    if (phase !== 'after' || adEligible !== null) return;
    // Decided once, when the call ends. The ticking clock stops while the screen is off or the
    // app is in the background, so read the real time instead of trusting the last tick.
    const end = Date.now();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNow(end);
    setAdEligible(!hasPlus && shouldShowAfterCallAd(agora.connectedAt ? (end - agora.connectedAt) / 1000 : 0));
  }, [phase, adEligible, agora.connectedAt, hasPlus]);
  // Load the ad during the call (after a minute of talking), so it's ready the moment the call ends.
  const [preloadAd, setPreloadAd] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!preloadAd && phase === 'live' && !hasPlus && shouldPreloadAfterCallAd(talkedSeconds)) setPreloadAd(true);
  }, [preloadAd, phase, hasPlus, talkedSeconds]);
  const adsReady = useAdsState() === 'ready';
  const afterAd = useInterstitialAd({
    adUnitId: interstitialAdUnitId(),
    autoLoad: adsReady && (preloadAd || (phase === 'after' && adEligible === true)),
  });
  const { status: adStatus, load: loadAd, show: showAd } = afterAd;
  const adLoadFailed = adStatus === 'no-fill' || (adStatus === 'error' && afterAd.error?.phase !== 'show');
  // If loading failed during the call, try once more now that it's over.
  const retriedAd = useRef(false);
  useEffect(() => {
    if (!adsReady || !adEligible || !adLoadFailed || retriedAd.current) return;
    retriedAd.current = true;
    loadAd();
  }, [adsReady, adEligible, adLoadFailed, loadAd]);
  useEffect(() => {
    if (adStatus === 'showing') markFullScreenAdShown();
  }, [adStatus]);
  const pendingLeave = useRef<null | (() => void)>(null);
  const continueLeaving = useCallback(() => {
    const go = pendingLeave.current;
    pendingLeave.current = null;
    go?.();
  }, []);
  useEffect(() => {
    if (adStatus === 'closed' || adStatus === 'error' || adStatus === 'no-fill') continueLeaving();
  }, [adStatus, continueLeaving]);
  // Never keep someone on this screen because an ad didn't open.
  const watchForStuckShow = useShowWatchdog(adStatus, continueLeaving);
  const leave = (go: () => void) => {
    // A second tap while the ad is opening.
    if (pendingLeave.current && adStatus === 'loaded') return;
    pendingLeave.current = null;
    // Checked again here: they may have just watched an ad for minutes on this screen.
    if (adEligible && adStatus === 'loaded' && shouldShowAfterCallAd(talkedSeconds)) {
      pendingLeave.current = go;
      showAd();
      watchForStuckShow();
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
            <T variant="small" style={{ color: '#FDBA8C' }}>Free call with a friend</T>
          ) : isCaller && credits ? (
            <Pressable accessibilityRole="button" onPress={() => openSheet()}>
              <T variant="small" style={{ color: '#FDBA8C' }}>
                {Math.floor(credits.total_seconds / 60)} call minutes left · Get more
              </T>
            </Pressable>
          ) : null}
        </View>

        {/* Ask for a rating after every call that connected. Their average shows on their profile. */}
        {agora.connectedAt ? (
        <View style={{ gap: 10, alignItems: 'center' }}>
          <T variant="label" style={{ color: NIGHT.text }}>{displayName ? `How was your call with ${displayName}?` : 'How was the call?'}</T>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable
                key={n}
                accessibilityRole="button"
                accessibilityLabel={`${n} out of 5`}
                onPress={() => {
                  haptic.select();
                  setRating(n);
                  track('call_rated', { stars: n });
                  if (call) rateCall(call, n).catch(() => {});
                }}
                style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ fontSize: 34, color: n <= rating ? '#FBBF24' : 'rgba(255,255,255,0.22)' }}>★</Text>
              </Pressable>
            ))}
          </View>
          <T variant="small" style={{ color: NIGHT.muted, textAlign: 'center' }}>
            {rating ? 'Thanks! Only the average of everyone\u2019s ratings shows on their profile.' : 'Your rating is private. Only an average shows on their profile.'}
          </T>
        </View>
        ) : null}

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
          style={{ fontFamily: fonts.body, fontSize: agora.state === 'connected' ? 40 : 20, letterSpacing: agora.state === 'connected' ? 2 : 0.3, color: NIGHT.text, fontVariant: ['tabular-nums'], opacity: 0.95 }}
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

        {/* Something to talk about: Would you rather / On this day, the same card for both people. */}
        {id ? <CallPrompt callId={id} /> : null}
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
            backgroundColor: i ? 'rgba(194,65,12,0.28)' : 'rgba(167,139,250,0.30)',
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
