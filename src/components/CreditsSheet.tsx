import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { adIsStale } from '../lib/adRules';
import {
  markFullScreenAdShown,
  prepareAds,
  rewardedAdUnitId,
  useAdsState,
  useRewardedAd,
  useShowWatchdog,
} from '../lib/ads';
import { claimAdReward } from '../lib/api';
import type { Credits } from '../lib/types';
import { fonts } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from './icons';
import { NooksPlusBadge } from './NooksPlus';
import { Button, T } from './ui';

const SHOW_FAILED = 'That ad couldn’t open. Getting another one…';

export function CreditsSheet({
  visible,
  reason,
  credits,
  onCredits,
  onClose,
}: {
  visible: boolean;
  reason?: string;
  credits: Credits | null;
  onCredits: (c: Credits) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const adsState = useAdsState();
  const adsLeft = credits?.ads_left ?? 0;
  // This sheet is always mounted, so only load an ad while it's open and can be watched.
  // Loading at every app start fetched ads nobody saw, and they were too old by the time
  // someone wanted one.
  const wantAd = visible && adsLeft > 0 && adsState === 'ready';
  const ad = useRewardedAd({ adUnitId: rewardedAdUnitId(), autoLoad: wantAd });
  const { status, error, load, show, destroy } = ad;
  const [message, setMessage] = useState<string | null>(null);
  const claimedForShow = useRef(false);

  // Google confirmed the ad was watched: add the minutes.
  useEffect(() => {
    if (!ad.earnedReward || claimedForShow.current) return;
    claimedForShow.current = true;
    markFullScreenAdShown();
    claimAdReward()
      .then((c) => {
        onCredits(c);
        setMessage(`+${Math.round(c.ad_seconds / 60)} minutes added. Enjoy your chat!`);
      })
      .catch((e) => setMessage(e instanceof Error ? e.message : 'Could not add minutes.'));
  }, [ad.earnedReward, onCredits]);

  const loadedAt = useRef<number | null>(null);
  useEffect(() => {
    if (status === 'loaded') loadedAt.current = Date.now();
  }, [status]);

  const replaceAd = useCallback(() => {
    destroy();
    load();
  }, [destroy, load]);

  // Get the next ad ready after one is closed.
  useEffect(() => {
    if (status === 'closed' && wantAd) load();
  }, [status, wantAd, load]);

  // Each time the sheet opens: try again after an earlier failure, and swap an ad that's too old.
  const latestStatus = useRef(status);
  useEffect(() => {
    latestStatus.current = status;
  }, [status]);
  useEffect(() => {
    if (!wantAd) return;
    if (latestStatus.current === 'error' || latestStatus.current === 'no-fill') load();
    else if (latestStatus.current === 'loaded' && adIsStale(loadedAt.current, Date.now())) replaceAd();
  }, [wantAd, load, replaceAd]);
  useEffect(() => {
    if (visible && adsState === 'blocked') prepareAds();
  }, [visible, adsState]);

  // The ad was ready but couldn't open: say so and get another one.
  const showFailed = status === 'error' && error?.phase === 'show';
  useEffect(() => {
    if (!showFailed) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMessage(SHOW_FAILED);
    load();
  }, [showFailed, load]);
  const watchForStuckShow = useShowWatchdog(status, () => {
    setMessage(SHOW_FAILED);
    replaceAd();
  });

  const watch = () => {
    setMessage(null);
    claimedForShow.current = false;
    if (status === 'loaded') {
      if (adIsStale(loadedAt.current, Date.now())) {
        replaceAd();
        return;
      }
      show();
      watchForStuckShow();
    } else if (status === 'no-fill' || status === 'error' || adsState === 'blocked') {
      setMessage('No ad is available right now. Try again in a minute.');
      if (adsState === 'blocked') prepareAds();
      else load();
    }
  };

  const total = credits?.total_seconds ?? 0;
  const minutes = Math.floor(total / 60);
  const adMinutes = Math.round((credits?.ad_seconds ?? 300) / 60);
  const loading = adsState !== 'blocked' && (status === 'loading' || status === 'idle' || status === 'showing');

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: colors.overlay }} />
      <SafeAreaView
        edges={['bottom']}
        style={{ backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, gap: 16 }}
      >
        <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border2 }} />
        {reason ? (
          <View style={{ padding: 12, borderRadius: 14, backgroundColor: colors.noticeBg }}>
            <T variant="small" style={{ color: colors.noticeFg }}>{reason}</T>
          </View>
        ) : null}

        <View style={{ alignItems: 'center', gap: 4 }}>
          <T variant="caps" muted>Call minutes</T>
          <Text style={{ fontFamily: fonts.display, fontSize: 56, lineHeight: 62, color: colors.text }}>{minutes}</Text>
          <T muted>
            {Math.floor((credits?.free_seconds ?? 0) / 60)} free today · {Math.floor((credits?.bonus_seconds ?? 0) / 60)} from ads
          </T>
        </View>

        <View style={{ gap: 6, padding: 14, borderRadius: 16, backgroundColor: colors.surface }}>
          <T variant="label">How minutes work</T>
          <T variant="small" muted>Only the person who calls uses minutes. Answering is always free.</T>
          <T variant="small" muted>You get 15 free minutes every day. Minutes from ads never expire.</T>
        </View>

        <Button
          title={adsLeft > 0 ? `Watch a short ad · +${adMinutes} min` : 'Ad limit reached for today'}
          icon={<Icon name="play" size={16} color={colors.onAccent} />}
          onPress={watch}
          loading={loading && adsLeft > 0}
          disabled={adsLeft <= 0}
        />
        {adsLeft > 0 ? (
          <T variant="small" muted style={{ textAlign: 'center' }}>
            {adsLeft} {adsLeft === 1 ? 'ad' : 'ads'} left today
          </T>
        ) : null}
        {message ? <T style={{ textAlign: 'center' }}>{message}</T> : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            onClose();
            router.push('/invite');
          }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16, backgroundColor: colors.surface }}
        >
          <Icon name="people" size={26} color={colors.accentText} />
          <View style={{ flex: 1 }}>
            <T variant="label">Invite 3 friends</T>
            <T variant="small" muted>Get 3 days of free, unlimited calls</T>
          </View>
          <Icon name="chevronRight" size={18} color={colors.muted} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            onClose();
            router.push({ pathname: '/owl-plus', params: { from: 'call_minutes' } });
          }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16, backgroundColor: colors.surface }}
        >
          <NooksPlusBadge size={24} />
          <View style={{ flex: 1 }}>
            <T variant="label">Get Nooks Plus</T>
            <T variant="small" muted>Unlimited calls, every day</T>
          </View>
          <Icon name="chevronRight" size={18} color={colors.muted} />
        </Pressable>
        <Button kind="ghost" title="Done" onPress={onClose} />
      </SafeAreaView>
    </Modal>
  );
}

export function CreditsPill({ seconds, onPress }: { seconds: number | null | undefined; onPress: () => void }) {
  const { colors } = useTheme();
  const low = (seconds ?? 0) < 120;
  // 4 hours or more means the free-calls reward is on.
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={(seconds ?? 0) >= 14400 ? 'Unlimited call minutes' : `${Math.floor((seconds ?? 0) / 60)} call minutes left. Get more`}
      onPress={onPress}
      style={{
        minHeight: 36,
        paddingHorizontal: 12,
        borderRadius: 999,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: low ? colors.warnBg : colors.fill,
      }}
    >
      <Icon name="phone" size={15} color={low ? colors.warnFg : colors.text} />
      <Text style={{ fontFamily: fonts.bodySemi, fontSize: 13, color: low ? colors.warnFg : colors.text }}>
        {seconds == null ? '…' : seconds >= 14400 ? 'Unlimited' : `${Math.floor(seconds / 60)} min`}
      </Text>
    </Pressable>
  );
}
