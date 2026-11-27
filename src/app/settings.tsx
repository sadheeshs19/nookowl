import { router } from 'expo-router';
import { useState } from 'react';
import { PrivacyPromise } from '../components/PrivacyPromise';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Group, Row, TILE } from '../components/Grouped';
import { Icon } from '../components/icons';
import { Chip, Segmented, T, Toggle } from '../components/ui';
import { deleteMyAccount, setAllowCardChats, setGender, setPrivateProfile, setShowAge, setWhoCanCall } from '../lib/api';
import { GENDERS, WHO_CAN_CALL, type Gender, type WhoCanCall } from '../lib/gender';
import { useAuth } from '../lib/auth';
import { showAdPrivacyOptions } from '../lib/ads';
import { unregisterPush } from '../lib/push';
import { useTheme, type ThemePreference } from '../theme/ThemeProvider';
import { useSoundsSetting } from '../lib/sounds';

export default function SettingsScreen() {
  const { colors, preference, setPreference } = useTheme();
  const { profile, refreshProfile, signOut } = useAuth();
  const [deleting, setDeleting] = useState(false);
  const [previewWelcome, setPreviewWelcome] = useState(false);
  const [sounds, setSounds] = useSoundsSetting();

  // Leave the signed-in screens behind and land on Welcome. Without this, Settings
  // stays on top of the stack and shows an empty page once the profile is gone.
  const goToWelcome = () => {
    if (router.canDismiss()) router.dismissAll();
    router.replace('/welcome');
  };

  // Gender can be changed only once (the server enforces it too), so ask first.
  const changeGender = (g: Gender) => {
    if (!profile || profile.gender === g || (profile.gender_changes ?? 0) >= 1) return;
    const label = GENDERS.find((x) => x.key === g)?.label ?? g;
    // Sign-up doesn't ask for gender, so the first pick is free and needs no warning.
    if (!profile.gender) {
      setGender(g)
        .then(() => refreshProfile())
        .catch((e) => Alert.alert('Could not update', e instanceof Error ? e.message : ''));
      return;
    }
    Alert.alert(
      `Change to ${label}?`,
      'You can only change your gender once. After this it can’t be changed again in the app.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Change',
          onPress: async () => {
            try {
              await setGender(g);
              await refreshProfile();
            } catch (e) {
              Alert.alert('Could not update', e instanceof Error ? e.message : '');
            }
          },
        },
      ],
    );
  };

  const changeWhoCanCall = async (w: WhoCanCall) => {
    try {
      await setWhoCanCall(w);
      await refreshProfile();
    } catch (e) {
      Alert.alert('Could not update', e instanceof Error ? e.message : '');
    }
  };

  const changeCardChats = async (v: boolean) => {
    try {
      await setAllowCardChats(v);
      await refreshProfile();
    } catch (e) {
      Alert.alert('Could not update', e instanceof Error ? e.message : '');
    }
  };

  const changePrivate = async (v: boolean) => {
    try {
      await setPrivateProfile(v);
      await refreshProfile();
    } catch (e) {
      Alert.alert('Could not update', e instanceof Error ? e.message : '');
    }
  };

  const changeShowAge = async (v: boolean) => {
    try {
      await setShowAge(v);
      await refreshProfile();
    } catch (e) {
      Alert.alert('Could not update', e instanceof Error ? e.message : '');
    }
  };

  const confirmDeleteAccount = () =>
    Alert.alert(
      'Delete your account?',
      'This permanently deletes your profile, photos, topics, comments, chats, voice notes, hoots, call history and minutes. It can’t be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete forever',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await deleteMyAccount();
              await signOut().catch(() => {});
              goToWelcome();
            } catch (e) {
              Alert.alert('Couldn’t delete your account', `${e instanceof Error ? e.message : ''} Try again, or email us from Support.`);
            } finally {
              setDeleting(false);
            }
          },
        },
      ],
    );

  if (!profile) return null;

  const age = new Date().getFullYear() - profile.birth_year;
  const who = profile.who_can_call ?? 'everyone';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="back" color={colors.accentText} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 48, gap: 26 }}>
        <T variant="title" style={{ marginLeft: 4 }}>Settings</T>

        <Group
          title="Privacy"
          footer={`${WHO_CAN_CALL.find((w) => w.key === who)?.hint ?? ''} Hiding personal details keeps your city, bio and cover photo from strangers; your interests, languages and topics stay visible, and people you chat with see everything.`}
        >
          <Row
            icon="phone"
            tint={TILE.green}
            title="Who can reach me"
            below={
              <View style={{ gap: 10 }}>
                <Segmented<WhoCanCall>
                  value={who}
                  onChange={changeWhoCanCall}
                  options={WHO_CAN_CALL.map((w) => ({ key: w.key, label: w.label }))}
                />
                {/* Messages from People ride along with calls, so it's one setting, not two. */}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <T variant="small" muted style={{ flex: 1 }}>
                    {profile.allow_card_chats === false ? 'Call requests only, no messages from People' : 'They can also message you from People'}
                  </T>
                  <Toggle accessibilityLabel="Allow messages from People" value={profile.allow_card_chats !== false} onValueChange={changeCardChats} />
                </View>
              </View>
            }
          />
          <Row
            icon="cake"
            tint={TILE.orange}
            title="Show my age"
            subtitle={profile.show_age === false ? 'Hidden' : `Shown as ${age} · your birth year is never shown`}
            right={<Toggle accessibilityLabel="Show my age" value={profile.show_age !== false} onValueChange={changeShowAge} />}
          />
          <Row
            icon="lock"
            tint={TILE.indigo}
            title="Hide personal details"
            subtitle="City, bio and cover photo"
            right={<Toggle accessibilityLabel="Hide personal details" value={!!profile.is_private} onValueChange={changePrivate} />}
          />
        </Group>

        <Group title="Profile">
          <Row
            icon="user"
            tint={TILE.pink}
            title="Gender"
            below={
              (profile.gender_changes ?? 0) >= 1 ? (
                // Already changed once: show it, but it can't be changed again here.
                <View style={{ gap: 6 }}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    <Chip label={GENDERS.find((g) => g.key === profile.gender)?.label ?? 'Prefer not to say'} selected onPress={() => {}} />
                  </View>
                  <T variant="small" muted>You’ve already changed this once. To change it again, contact support.</T>
                </View>
              ) : (
                <View style={{ gap: 6 }}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {GENDERS.map((g) => (
                      <Chip key={g.key} label={g.label} selected={profile.gender === g.key} onPress={() => changeGender(g.key)} />
                    ))}
                  </View>
                  <T variant="small" muted>{profile.gender ? 'You can change this once.' : 'Pick yours. After that, you can change it once.'}</T>
                </View>
              )
            }
          />
          <Row icon="card" tint={TILE.teal} title="Edit bio, city and languages" onPress={() => router.push('/edit-profile')} />
        </Group>

        <Group title="Appearance and sound">
          <Row
            icon="moon"
            tint={TILE.purple}
            title="Theme"
            below={
              <Segmented<ThemePreference>
                value={preference}
                onChange={setPreference}
                options={[
                  { key: 'system', label: 'System' },
                  { key: 'light', label: 'Light' },
                  { key: 'dark', label: 'Dark' },
                ]}
              />
            }
          />
          <Row
            icon="speaker"
            tint={TILE.pink}
            title="Sounds"
            subtitle="A soft hoot and call chime"
            right={<Toggle accessibilityLabel="Sounds" value={sounds} onValueChange={setSounds} />}
          />
        </Group>

        <Group title="Help">
          <Row icon="doc" tint={TILE.grey} title="Terms of Use" onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: 'terms' } })} />
          <Row icon="shield" tint={TILE.blue} title="Privacy Policy" onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: 'privacy' } })} />
          <Row icon="help" tint={TILE.green} title="Support and contact" onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: 'support' } })} />
          <Row
            icon="settings"
            tint={TILE.grey}
            title="Ad choices"
            onPress={async () => {
              if (!(await showAdPrivacyOptions())) {
                Alert.alert('Ad choices', 'There are no ad choices to change in your region. On iPhone you can also turn off tracking in Settings → Privacy & Security → Tracking.');
              }
            }}
          />
        </Group>

        <Group>
          <Row
            icon="logout"
            tint={TILE.grey}
            title="Sign out"
            onPress={async () => {
              await Promise.race([unregisterPush(), new Promise((r) => setTimeout(r, 3000))]);
              await signOut();
              goToWelcome();
            }}
          />
          <Row
            icon="trash"
            tint={TILE.red}
            title="Delete account"
            destructive
            right={deleting ? <ActivityIndicator color={colors.danger} /> : undefined}
            onPress={deleting ? undefined : confirmDeleteAccount}
          />
        </Group>
        {/* Dev only (Expo Go / dev builds, never in the store app): see the one-time welcome screen again. */}
        {__DEV__ ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setPreviewWelcome(true)}
            style={{ alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 16, borderRadius: 999, backgroundColor: colors.fill }}
          >
            <T variant="small" muted>Dev: preview welcome screen</T>
          </Pressable>
        ) : null}
      </ScrollView>
      {__DEV__ ? <PrivacyPromise visible={previewWelcome} onContinue={() => setPreviewWelcome(false)} /> : null}
    </SafeAreaView>
  );
}
