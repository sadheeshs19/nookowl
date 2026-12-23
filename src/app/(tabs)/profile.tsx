import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Animated, ActivityIndicator, Alert, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CompactTitleBar, useCollapsingTitle } from '../../components/LargeTitle';
import { useTabBarSpace } from '../../components/GlassTabBar';
import { Icon } from '../../components/icons';
import { GenderAge } from '../../components/GenderAge';
import { NooksPlusBadge } from '../../components/NooksPlus';
import { CoverSheet } from '../../components/CoverSheet';
import { GiftShelf, WornGift } from '../../components/GiftShelf';
import { ProfileCover } from '../../components/ProfileCover';
import { Avatar, Button, Card, Empty, PlusMark, T, Toggle } from '../../components/ui';
import { deleteTopic, getFeed, getProfileStats, isAdmin, listProfileVisitors, ratingText, type ProfileStats, setIncognito, setOpenToCalls, setProfileImage, VISITORS_SEEN_KEY } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useCredits } from '../../lib/credits';
import { timeAgo } from '../../lib/format';
import { giftType, listGifts, type Gift } from '../../lib/gifts';
import { deleteProfileImage, pickAndUploadProfileImage, presetCoverPath, type CoverPreset, type ProfileImageKind } from '../../lib/images';
import type { FeedTopic } from '../../lib/types';
import { fonts } from '../../theme/colors';
import { countryLabel } from '../../lib/countries';
import { useTheme } from '../../theme/ThemeProvider';

export default function ProfileScreen() {
  const { colors, isDark, setPreference } = useTheme();
  const { scrollY, onScroll } = useCollapsingTitle();
  const tabSpace = useTabBarSpace(20);
  const { profile, refreshProfile } = useAuth();
  const { credits, openSheet, invite, hasPass, hasPlus } = useCredits();
  const [topics, setTopics] = useState<FeedTopic[]>([]);
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [gifts, setGifts] = useState<Gift[]>([]);
  const [open, setOpen] = useState(profile?.open_to_calls ?? false);
  const [uploading, setUploading] = useState<ProfileImageKind | null>(null);
  const [admin, setAdmin] = useState(false);
  // Profile visitors in the last 30 days, and how many are new since I last looked.
  const [visitors, setVisitors] = useState<{ total: number; fresh: number } | null>(null);
  const loadVisitors = useCallback(async () => {
    try {
      const [list, seenAt] = await Promise.all([listProfileVisitors(), AsyncStorage.getItem(VISITORS_SEEN_KEY)]);
      setVisitors({ total: list.length, fresh: list.filter((v) => !seenAt || v.visited_at > seenAt).length });
    } catch {
      // Until the visitors migration is run, the row just says "See who looked".
    }
  }, []);

  const load = useCallback(async () => {
    if (!profile) return;
    setOpen(profile.open_to_calls);
    isAdmin().then(setAdmin, () => {});
    // My call rating (until the stats function is set up, it just shows "New").
    getProfileStats(profile.id).then(setStats, () => {});
    listGifts(profile.id).then(setGifts, () => {});
    try {
      setTopics(await getFeed(undefined, profile.id));
    } catch {
      // keep what we have
    }
  }, [profile]);

  useFocusEffect(
    useCallback(() => {
      load();
      loadVisitors();
    }, [load, loadVisitors]),
  );

  // Incognito is Nooks Plus only; it switches off by itself when Nooks Plus ends.
  const [incognitoOn, setIncognitoOn] = useState(!!profile?.incognito);
  const [incognitoInfo, setIncognitoInfo] = useState(false);
  const incognito = hasPlus && incognitoOn;
  const toggleIncognito = async (v: boolean) => {
    if (!hasPlus) {
      router.push({ pathname: '/owl-plus', params: { from: 'incognito' } });
      return;
    }
    setIncognitoOn(v);
    try {
      await setIncognito(v);
      await refreshProfile();
    } catch (e) {
      setIncognitoOn(!v);
      Alert.alert('Could not update', e instanceof Error ? e.message : '');
    }
  };

  const toggleOpen = async (v: boolean) => {
    setOpen(v);
    try {
      await setOpenToCalls(v);
      await refreshProfile();
    } catch (e) {
      setOpen(!v);
      Alert.alert('Could not update', e instanceof Error ? e.message : '');
    }
  };

  // The bottom sheet for choosing a cover (bookshelf, night sky, plain black, or a Nooks+ cover).
  const [coverSheet, setCoverSheet] = useState(false);

  const changeImage = async (kind: ProfileImageKind) => {
    if (!profile) return;
    const old = kind === 'avatar' ? profile.avatar_path : profile.cover_path;
    try {
      setUploading(kind);
      const path = await pickAndUploadProfileImage(profile.id, kind);
      if (!path) return;
      await setProfileImage(kind, path);
      await refreshProfile();
      deleteProfileImage(old);
    } catch (e) {
      Alert.alert('Could not update the photo', e instanceof Error ? e.message : '');
    } finally {
      setUploading(null);
    }
  };

  const removeImage = async (kind: ProfileImageKind) => {
    if (!profile) return;
    const old = kind === 'avatar' ? profile.avatar_path : profile.cover_path;
    try {
      await setProfileImage(kind, null);
      await refreshProfile();
      deleteProfileImage(old);
    } catch (e) {
      Alert.alert('Could not remove the photo', e instanceof Error ? e.message : '');
    }
  };

  // Pick one of the built-in covers (the bookshelf is the default, saved as no cover at all).
  const chooseCoverPreset = async (preset: CoverPreset) => {
    if (!profile) return;
    const old = profile.cover_path;
    try {
      await setProfileImage('cover', preset === 'shelf' ? null : presetCoverPath(profile.id, preset));
      await refreshProfile();
      deleteProfileImage(old);
    } catch (e) {
      Alert.alert('Could not change the cover', e instanceof Error ? e.message : '');
    }
  };

  const imageMenu = (kind: ProfileImageKind) => {
    const has = kind === 'avatar' ? !!profile?.avatar_path : !!profile?.cover_path;
    const label = kind === 'avatar' ? 'Profile picture' : 'Cover image';
    if (!has) return changeImage(kind);
    Alert.alert(label, undefined, [
      { text: 'Choose a new photo', onPress: () => changeImage(kind) },
      { text: 'Remove', style: 'destructive', onPress: () => removeImage(kind) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const confirmDelete = (t: FeedTopic) =>
    Alert.alert('Delete this topic?', 'Its likes and comments will be removed too.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteTopic(t.id).catch(() => {});
          load();
        },
      },
    ]);

  if (!profile) return null;

  const openGift = (id: string) => router.push({ pathname: '/gift/[id]', params: { id } });
  const shelf = gifts.filter((g) => g.status === 'shown');
  // New ones first, then the ones kept private.
  const offShelf = [...gifts.filter((g) => g.status === 'new'), ...gifts.filter((g) => g.status === 'private')];

  const likes = topics.reduce((a, t) => a + Number(t.like_count), 0);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={{ padding: 20, paddingTop: 8, gap: 16, paddingBottom: tabSpace }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <T variant="title" style={{ flex: 1 }}>Profile</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Profile visitors${visitors?.total ? `, ${visitors.total} in the last 30 days` : ''}${visitors?.fresh ? `, ${visitors.fresh} new` : ''}`}
              onPress={() => router.push('/visitors')}
              style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card }}
            >
              <Icon name="eye" size={22} color={colors.text} />
              {visitors?.fresh ? (
                <View
                  style={{
                    position: 'absolute', top: 2, right: 0, minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9,
                    backgroundColor: colors.badge, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.bg,
                  }}
                >
                  <Text style={{ fontFamily: fonts.bodySemi, fontSize: 10, color: '#FFFFFF' }}>{visitors.fresh > 9 ? '9+' : visitors.fresh}</Text>
                </View>
              ) : null}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              onPress={() => setPreference(isDark ? 'light' : 'dark')}
              style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card }}
            >
              <Icon name={isDark ? 'sun' : 'moon'} size={22} color={colors.text} />
            </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Settings"
            onPress={() => router.push('/settings')}
            style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card }}
          >
            <Icon name="settings" size={22} color={colors.text} />
          </Pressable>
          </View>
        </View>

        <View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change cover image"
            onPress={() => setCoverSheet(true)}
            style={{ height: 150, borderRadius: 20, overflow: 'hidden', backgroundColor: colors.fill }}
          >
            <ProfileCover path={profile.cover_path} seed={profile.id} plus={hasPlus} />
            {uploading === 'cover' ? (
              <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.overlay }}>
                <ActivityIndicator color="#FFFFFF" />
              </View>
            ) : (
              <View style={{ position: 'absolute', right: 10, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.overlay }}>
                <Icon name="camera" size={14} color="#FFFFFF" />
                <Text style={{ fontFamily: fonts.bodySemi, fontSize: 12, color: '#FFFFFF' }}>Change cover</Text>
              </View>
            )}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={profile.avatar_path ? 'Change profile picture' : 'Add a profile picture'}
            onPress={() => imageMenu('avatar')}
            style={{ marginTop: -56, marginLeft: 16, alignSelf: 'flex-start' }}
          >
            <View style={{ padding: 4, borderRadius: 60, backgroundColor: colors.bg }}>
              <Avatar name={profile.username} path={profile.avatar_path} size={108} />
              {uploading === 'avatar' ? (
                <View style={{ position: 'absolute', top: 4, left: 4, width: 108, height: 108, borderRadius: 54, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.overlay }}>
                  <ActivityIndicator color="#FFFFFF" />
                </View>
              ) : null}
            </View>
            <View style={{ position: 'absolute', right: 2, bottom: 2, width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, borderWidth: 3, borderColor: colors.bg }}>
              <Icon name="camera" size={14} color={colors.onAccent} />
            </View>
          </Pressable>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: -6 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T variant="heading">{profile.username}</T>
              {hasPlus ? <PlusMark size={18} style={{ transform: [{ translateY: -8 }] }} /> : null}
              <GenderAge gender={profile.gender} age={profile.show_age === false ? null : new Date().getFullYear() - profile.birth_year} size="large" />
              <WornGift gifts={gifts} />
            </View>
            <T variant="small" muted>
              {[countryLabel(profile.country), profile.city, profile.languages.length ? `Speaks ${profile.languages.join(', ')}` : null].filter(Boolean).join(' · ')}
            </T>
            {profile.bio ? (
              <T variant="small">{profile.bio}</T>
            ) : (
              <Pressable accessibilityRole="button" onPress={() => router.push('/edit-profile')}>
                <T variant="small" style={{ color: colors.accentText }}>+ Add a bio so people know what to talk about</T>
              </Pressable>
            )}
          </View>
        </View>

        <Button
          kind="secondary"
          title="Edit profile"
          icon={<Icon name="user" size={18} color={colors.text} />}
          onPress={() => router.push('/edit-profile')}
        />

        {/* Sign-up only asks the basics, so nudge people to fill in the rest. Gone once it's all there. */}
        {(() => {
          const missing = [
            !profile.gender ? { key: 'gender', label: 'Your gender', hint: 'Needed to reach people who only take calls from women or men', go: '/settings' as const } : null,
            !profile.bio ? { key: 'about', label: 'A line about you, country and languages', hint: 'So people know what to talk to you about', go: '/edit-profile' as const } : null,
          ].filter((m): m is NonNullable<typeof m> => m !== null);
          if (!missing.length) return null;
          return (
            <View style={{ borderRadius: 20, backgroundColor: colors.card, overflow: 'hidden' }}>
              <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6 }}>
                <T variant="label">Finish your profile</T>
              </View>
              {missing.map((m) => (
                <Pressable
                  key={m.key}
                  accessibilityRole="button"
                  accessibilityLabel={`Add ${m.label.toLowerCase()}`}
                  onPress={() => router.push(m.go)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 0.5, borderTopColor: colors.border }}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <T style={{ color: colors.accentText }}>+ {m.label}</T>
                    <T variant="small" muted>{m.hint}</T>
                  </View>
                  <Icon name="chevronRight" size={18} color={colors.muted} />
                </Pressable>
              ))}
            </View>
          );
        })()}

        {/* Your numbers, in one card */}
        <View style={{ flexDirection: 'row', borderRadius: 20, backgroundColor: colors.card, paddingVertical: 12 }}>
          {[
            ['Topics', topics.length],
            ['Likes', likes],
            ['Rating', stats ? ratingText(stats) : 'New'],
          ].map(([label, n], i) => (
            <View
              key={label}
              style={{ flex: 1, alignItems: 'center', gap: 2, borderLeftWidth: i ? 0.5 : 0, borderLeftColor: colors.border }}
            >
              <Text style={{ fontFamily: fonts.display, fontSize: 22, color: colors.text }}>{n}</Text>
              <T variant="small" muted>{label}</T>
            </View>
          ))}
        </View>

        {/* Gifts people gave me: the shelf everyone sees, then the ones only I see */}
        {gifts.length ? (
          <View style={{ gap: 10 }}>
            <T variant="caps" muted>Your gifts</T>
            <GiftShelf gifts={shelf} onOpen={openGift} />
            {offShelf.length ? (
              <View style={{ borderRadius: 20, backgroundColor: colors.card, paddingVertical: 14, gap: 10 }}>
                <T variant="small" muted style={{ paddingHorizontal: 16 }}>Only you see these. Tap one to put it on your profile.</T>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: 16 }}>
                  {offShelf.map((g) => {
                    const type = giftType(g.gift);
                    return type ? (
                      <Pressable
                        key={g.id}
                        accessibilityRole="button"
                        accessibilityLabel={`${type.name} from ${g.username ?? 'a friend'}${g.status === 'new' ? ', new' : ', private'}`}
                        onPress={() => openGift(g.id)}
                        style={({ pressed }) => ({ width: 78, alignItems: 'center', gap: 4, opacity: pressed ? 0.7 : 1 })}
                      >
                        <Image source={type.image} resizeMode="contain" accessible={false} style={{ width: 72, height: 72 }} />
                        {g.status === 'new' ? (
                          <View style={{ position: 'absolute', top: 0, right: 2, width: 12, height: 12, borderRadius: 6, backgroundColor: colors.badge, borderWidth: 2, borderColor: colors.card }} />
                        ) : null}
                        <T variant="small" muted numberOfLines={1}>{g.username ?? 'A friend'}</T>
                      </Pressable>
                    ) : null;
                  })}
                </ScrollView>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Status: who can find you */}
        <View style={{ borderRadius: 20, backgroundColor: colors.card, overflow: 'hidden' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 60 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: open ? colors.online : colors.muted }} />
            <View style={{ flex: 1, gap: 1 }}>
              <T variant="label">Open to calls</T>
              <T variant="small" muted>{open ? 'People can find you and send call requests' : 'You’re hidden from People'}</T>
            </View>
            <Toggle accessibilityLabel="Open to calls" value={open} onValueChange={toggleOpen} onColor={colors.online} />
          </View>
          <View style={{ height: 0.5, marginLeft: 38, backgroundColor: colors.border }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 60 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Incognito, Nooks Plus. Show details"
              accessibilityState={{ expanded: incognitoInfo }}
              onPress={() => setIncognitoInfo((v) => !v)}
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60 }}
            >
              <Icon name="lock" size={14} color={colors.muted} />
              <T variant="label">Incognito</T>
              <NooksPlusBadge size={16} />
              <View style={{ transform: [{ rotate: incognitoInfo ? '180deg' : '0deg' }] }}>
                <Icon name="chevronDown" size={16} color={colors.muted} />
              </View>
            </Pressable>
            <Toggle accessibilityLabel="Incognito" value={incognito} onValueChange={toggleIncognito} />
          </View>
          {incognitoInfo ? (
            <T variant="small" muted style={{ paddingLeft: 38, paddingRight: 16, paddingBottom: 14, marginTop: -6 }}>
              {incognito
                ? 'You’re hidden from People and your profile visits don’t show. You can still message people and send call requests.'
                : 'Hide from People and browse profiles without showing up in their visitors. You can still message and send call requests.'}
            </T>
          ) : null}
        </View>

        {/* Calls: minutes, free calls from friends, and Nooks Plus */}
        <View style={{ borderRadius: 20, backgroundColor: colors.card, overflow: 'hidden' }}>
          <Pressable
            accessibilityRole="button"
            onPress={() => openSheet()}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 60, opacity: pressed ? 0.7 : 1 })}
          >
            <Icon name="phone" size={20} color={colors.accentText} />
            <View style={{ flex: 1, gap: 1 }}>
              <T variant="label">{hasPass || hasPlus ? 'Unlimited call minutes' : credits ? `${Math.floor(credits.total_seconds / 60)} call minutes` : 'Call minutes'}</T>
              <T variant="small" muted>
                {hasPlus ? 'Included with Nooks Plus' : hasPass ? 'Free calls from inviting friends' : '15 free every day · watch an ad for more'}
              </T>
            </View>
            {hasPass || hasPlus ? null : <T variant="label" style={{ color: colors.accentText }}>Get more</T>}
          </Pressable>
          <View style={{ height: 0.5, marginLeft: 48, backgroundColor: colors.border }} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Invite friends and get free calls"
            onPress={() => router.push('/invite')}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 60, opacity: pressed ? 0.7 : 1 })}
          >
            <Icon name="people" size={20} color={colors.accentText} />
            <View style={{ flex: 1, gap: 1 }}>
              <T variant="label">Invite friends</T>
              <T variant="small" muted>
                {invite
                  ? `${invite.friends_joined % invite.friends_per_pass} of ${invite.friends_per_pass} joined · get ${invite.pass_days} days of free calls`
                  : 'Invite 3 friends, get 3 days of free calls'}
              </T>
            </View>
            <Icon name="chevronRight" size={18} color={colors.muted} />
          </Pressable>
          <View style={{ height: 0.5, marginLeft: 48, backgroundColor: colors.border }} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hasPlus ? 'Nooks Plus is on' : 'Get Nooks Plus'}
            onPress={() => router.push({ pathname: '/owl-plus', params: { from: 'profile_row' } })}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 60, opacity: pressed ? 0.7 : 1 })}
          >
            <View style={{ width: 20, alignItems: 'center' }}>
              <Text style={{ fontFamily: fonts.display, fontSize: 18, color: '#F59E0B' }}>+</Text>
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <T variant="label">{hasPlus ? 'Nooks Plus is on' : 'Get'}</T>
                {hasPlus ? null : <NooksPlusBadge size={18} />}
              </View>
              <T variant="small" muted>{hasPlus ? 'Manage your subscription' : 'Unlimited calls, see who visited, incognito and more'}</T>
            </View>
            <Icon name="chevronRight" size={18} color={colors.muted} />
          </Pressable>
        </View>



        <T variant="caps" muted>Your topics</T>
        {topics.length === 0 ? (
          <Empty
            title="No topics yet"
            body="Post one and the likes and comments it gets will show up here."
            action={<Button title="Post a topic" onPress={() => router.push('/topic/new')} />}
          />
        ) : (
          topics.map((t) => (
            <Pressable key={t.id} onPress={() => router.push({ pathname: '/topic/[id]', params: { id: t.id } })} onLongPress={() => confirmDelete(t)}>
              <Card style={{ gap: 10 }}>
                <T variant="small" muted>Posted {timeAgo(t.created_at)}</T>
                <T variant="topic" style={{ fontSize: 18 }}>{t.body}</T>
                <View style={{ flexDirection: 'row', gap: 16 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Icon name="heart" filled size={18} color={colors.like} />
                    <T variant="label" style={{ color: colors.like }}>{t.like_count} likes</T>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Icon name="comment" size={18} color={colors.muted} />
                    <T variant="label" muted>{t.comment_count} comments</T>
                  </View>
                </View>
                {t.last_comment_body ? (
                  <Text style={{ fontFamily: fonts.body, fontSize: 14, color: colors.muted }} numberOfLines={2}>
                    <Text style={{ fontFamily: fonts.bodySemi, color: colors.text }}>{t.last_comment_username} </Text>
                    {t.last_comment_body}
                  </Text>
                ) : null}
              </Card>
            </Pressable>
          ))
        )}

        {profile.banned ? (
          <View style={{ padding: 14, borderRadius: 16, backgroundColor: colors.warnBg }}>
            <T variant="label" style={{ color: colors.warnFg }}>Your account is suspended</T>
            <T variant="small" style={{ color: colors.warnFg }}>
              A moderator suspended it for breaking the Terms of Use. You can’t post, message or call. Contact Support if you think this is a mistake.
            </T>
          </View>
        ) : null}

        {admin ? (
          <Button kind="secondary" title="Moderation: review reports" icon={<Icon name="flag" size={18} color={colors.text} />} onPress={() => router.push('/admin')} />
        ) : null}
      </Animated.ScrollView>
      <CompactTitleBar title="Profile" scrollY={scrollY} />
      <CoverSheet
        visible={coverSheet}
        current={profile.cover_path}
        seed={profile.id}
        onClose={() => setCoverSheet(false)}
        hasPlus={hasPlus}
        onPreset={chooseCoverPreset}
        onGetPlus={() => router.push({ pathname: '/owl-plus', params: { from: 'cover' } })}
      />
    </SafeAreaView>
  );
}
