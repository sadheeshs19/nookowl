import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HashtagPicker } from '../components/HashtagPicker';
import { Icon } from '../components/icons';
import { PrivacyPromise } from '../components/PrivacyPromise';
import { markFirstVisit } from '../components/FirstVisitCard';
import { Avatar, Button, Field, T } from '../components/ui';
import { track } from '../lib/analytics';
import { isUsernameTaken, saveProfile, setProfileImage } from '../lib/api';
import { useAuth } from '../lib/auth';
import { deleteProfileImage, pickAndUploadProfileImage } from '../lib/images';
import { deviceLanguages } from '../lib/languages';
import { suggestNickname } from '../lib/nickname';
import { useTheme } from '../theme/ThemeProvider';

/**
 * Sign-up, kept short so people can start talking fast:
 * the welcome card, then a photo (optional), nickname, birth year and the Terms,
 * then interests (optional). Everything else has a sensible default and lives in Profile and Settings.
 */
export default function Onboarding() {
  const { colors } = useTheme();
  const { session, refreshProfile } = useAuth();
  // New people see our privacy promise and house rules first.
  const [promised, setPromised] = useState(false);
  const [step, setStep] = useState<'details' | 'interests'>('details');

  const [avatarPath, setAvatarPath] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [username, setUsername] = useState(() => suggestNickname());
  const [birthYear, setBirthYear] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [hashtags, setHashtags] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const thisYear = new Date().getFullYear();

  useEffect(() => {
    track('signup_started');
  }, []);

  const choosePhoto = async () => {
    if (!session || uploading) return;
    const old = avatarPath;
    try {
      setUploading(true);
      const path = await pickAndUploadProfileImage(session.user.id, 'avatar');
      if (!path) return;
      setAvatarPath(path);
      deleteProfileImage(old);
    } catch (e) {
      Alert.alert('Could not add the photo', e instanceof Error ? e.message : '');
    } finally {
      setUploading(false);
    }
  };

  const next = async () => {
    setError(null);
    const name = username.trim();
    const year = Number(birthYear);
    if (!/^[A-Za-z0-9._]{3,24}$/.test(name)) {
      setError('Nicknames are 3–24 letters, numbers, dots or underscores.');
      track('signup_details_error', { reason: 'nickname_format' });
      return;
    }
    if (!Number.isInteger(year) || year < 1900 || year > thisYear) {
      setError('Enter the year you were born, like 1998.');
      track('signup_details_error', { reason: 'birth_year' });
      return;
    }
    if (year > thisYear - 18) {
      setError('Sorry, Nooks Owl is only for people aged 18 and over.');
      track('signup_details_error', { reason: 'under_18' });
      return;
    }
    if (!agreed) {
      setError('Please agree to the Terms of Use to continue.');
      track('signup_details_error', { reason: 'terms' });
      return;
    }
    if (!session) return;
    setBusy(true);
    try {
      if (await isUsernameTaken(name, session.user.id)) {
        setError('That nickname is taken. Try another.');
        track('signup_details_error', { reason: 'nickname_taken' });
        return;
      }
      track('signup_details_done', { has_photo: !!avatarPath });
      setStep('interests');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const finish = async (tags: string[]) => {
    if (!session) return;
    setError(null);
    setBusy(true);
    try {
      await saveProfile({
        id: session.user.id,
        username: username.trim(),
        birth_year: Number(birthYear),
        // Defaults people can change later in Profile and Settings.
        country: null,
        city: null,
        bio: null,
        languages: deviceLanguages(),
        gender: null,
        interests: [],
        hashtags: tags,
        // On from the start, so new people show up in People and others can ask them to talk.
        // The welcome card on Topics and Profile both have the switch to turn it off.
        open_to_calls: true,
        allow_card_chats: true,
        show_age: true,
      });
      if (avatarPath) {
        // The profile is saved either way; a photo that fails to attach can be added again from Profile.
        await setProfileImage('avatar', avatarPath).catch(() => {});
      }
      track('signup_completed', { has_photo: !!avatarPath, interests: tags.length });
      await markFirstVisit();
      await refreshProfile();
      router.replace('/(tabs)');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Something went wrong.';
      // Someone took the nickname in the moment between the two pages.
      if (/duplicate|unique/i.test(msg)) {
        setStep('details');
        setError('That nickname was just taken. Try another.');
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <PrivacyPromise
        visible={!promised}
        onContinue={() => {
          track('signup_privacy_continued');
          setPromised(true);
        }}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {step === 'details' ? (
          <ScrollView contentContainerStyle={{ padding: 24, gap: 20 }} keyboardShouldPersistTaps="handled">
            <View style={{ gap: 6 }}>
              <T variant="title">Set up your nook</T>
              <T muted>Your email is never shown. You can change all of this later in Profile.</T>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={avatarPath ? 'Change profile picture' : 'Add a profile picture, optional'}
              onPress={choosePhoto}
              style={{ alignSelf: 'center', alignItems: 'center', gap: 8 }}
            >
              <View>
                {avatarPath ? (
                  <Avatar name={username} path={avatarPath} size={104} />
                ) : (
                  <View style={{ width: 104, height: 104, borderRadius: 52, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="camera" size={30} color={colors.muted} />
                  </View>
                )}
                {uploading ? (
                  <View style={{ position: 'absolute', top: 0, left: 0, width: 104, height: 104, borderRadius: 52, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.overlay }}>
                    <ActivityIndicator color="#FFFFFF" />
                  </View>
                ) : null}
              </View>
              <T variant="small" style={{ color: colors.accentText }}>{avatarPath ? 'Change photo' : 'Add a photo (optional)'}</T>
            </Pressable>

            <Field
              label="Nickname"
              hint="We picked one for you. Change it if you like."
              value={username}
              onChangeText={setUsername}
              placeholder="oliver.talks"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Field
              label="Birth year"
              hint="Used to check you’re 18 or over, and only counted in totals. Your birth year is never shown."
              value={birthYear}
              onChangeText={(v) => setBirthYear(v.replace(/[^0-9]/g, '').slice(0, 4))}
              placeholder="1998"
              keyboardType="number-pad"
            />

            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: agreed }}
              onPress={() => setAgreed(!agreed)}
              style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}
            >
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 6,
                  borderWidth: 2,
                  borderColor: agreed ? colors.accent : colors.border2,
                  backgroundColor: agreed ? colors.accent : 'transparent',
                  marginTop: 2,
                }}
              />
              <T style={{ flex: 1 }}>
                I’m 18 or older and I agree to the Terms of Use, including zero tolerance for abusive or sexual content. I’ll be kind, and I won’t share anyone’s personal details or record calls.
              </T>
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 16, marginLeft: 36, marginTop: -8 }}>
              <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: 'terms' } })} hitSlop={8}>
                <T variant="small" style={{ color: colors.accentText }}>Read the Terms</T>
              </Pressable>
              <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: 'privacy' } })} hitSlop={8}>
                <T variant="small" style={{ color: colors.accentText }}>Privacy Policy</T>
              </Pressable>
            </View>

            {error ? <T style={{ color: colors.danger }}>{error}</T> : null}
            <Button title="Next" onPress={next} loading={busy} disabled={uploading} />
          </ScrollView>
        ) : (
          <ScrollView contentContainerStyle={{ padding: 24, gap: 20 }} keyboardShouldPersistTaps="handled">
            <View style={{ gap: 6 }}>
              <T variant="title">What do you like to talk about?</T>
              <T muted>Optional. These show on your card in People.</T>
            </View>

            <HashtagPicker value={hashtags} onChange={setHashtags} />

            {error ? <T style={{ color: colors.danger }}>{error}</T> : null}
            <View style={{ gap: 10 }}>
              <Button title="Start talking" onPress={() => finish(hashtags)} loading={busy} />
              <Button kind="ghost" title="Skip for now" onPress={() => finish([])} disabled={busy} />
              <Button kind="ghost" title="Back" onPress={() => setStep('details')} disabled={busy} />
            </View>
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
