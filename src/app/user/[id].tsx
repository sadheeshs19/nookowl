import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from '../../components/icons';
import { GenderAge } from '../../components/GenderAge';
import { PresenceLine } from '../../components/PresenceLine';
import { countryLabel } from '../../lib/countries';
import { NightCover } from '../../components/NightCover';
import { Avatar, Button, Card, Empty, T } from '../../components/ui';
import { block, getFeed, getOrStartConversation, getProfileView, recordProfileVisit, report, sendCallRequest } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useCredits } from '../../lib/credits';
import { timeAgo } from '../../lib/format';
import { profileImageUrl } from '../../lib/images';
import type { FeedTopic, ProfileView } from '../../lib/types';
import { fonts } from '../../theme/colors';
import { useTheme } from '../../theme/ThemeProvider';

export default function UserProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { session } = useAuth();
  const { credits, openSheet, hasPlus } = useCredits();
  const [person, setPerson] = useState<ProfileView | null>(null);
  const [topics, setTopics] = useState<FeedTopic[]>([]);
  const [loading, setLoading] = useState(true);
  const [requested, setRequested] = useState(false);
  // Opening animation: the photo pops in and the rest rises into place.
  const [enter] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (person) Animated.spring(enter, { toValue: 1, useNativeDriver: true, speed: 12, bounciness: 7 }).start();
  }, [enter, person]);

  const isMe = session?.user.id === id;

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const p = await getProfileView(id);
      setPerson(p);
      // Shows up in their "Profile visitors" list. Best-effort; never blocks the screen.
      if (p) recordProfileVisit(id).catch(() => {});
      setTopics(p ? await getFeed(undefined, id) : []);
    } catch {
      setPerson(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  useEffect(() => {
    if (isMe) router.replace('/(tabs)/profile');
  }, [isMe]);

  const requestCall = async () => {
    if (!person) return;
    if (credits && credits.total_seconds < 60) {
      openSheet('You need at least a minute of call time to send a call request. Watch a short ad to get more.');
      return;
    }
    try {
      await sendCallRequest(person.id);
      setRequested(true);
      Alert.alert('Call request sent', `We’ll ring you if ${person.username} accepts.`);
    } catch (e) {
      Alert.alert('Could not send the request', e instanceof Error ? e.message : '');
    }
  };

  const chat = async () => {
    if (!person) return;
    // No chat yet: messaging before a call is a Nooks Plus perk.
    if (!person.conversation_id && !hasPlus) {
      router.push('/owl-plus');
      return;
    }
    try {
      const conv = person.conversation_id ? { id: person.conversation_id } : await getOrStartConversation(person.id);
      router.push({ pathname: '/chat/[id]', params: { id: conv.id } });
    } catch (e) {
      Alert.alert('Could not start a chat', e instanceof Error ? e.message : '');
    }
  };

  const more = () => {
    if (!person) return;
    Alert.alert(person.username, undefined, [
      {
        text: 'Report',
        onPress: () =>
          report({ userId: person.id }, 'Reported from profile')
            .then(() => Alert.alert('Thanks', 'Our team will review this.'))
            .catch(() => {}),
      },
      {
        text: 'Block',
        style: 'destructive',
        onPress: () =>
          block(person.id)
            .then(() => router.back())
            .catch(() => {}),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="back" color={colors.text} />
      </Pressable>
      <View style={{ flex: 1 }} />
      {person ? (
        <Pressable accessibilityRole="button" accessibilityLabel="More options: report or block" onPress={more} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="more" color={colors.text} />
        </Pressable>
      ) : null}
    </View>
  );

  if (loading || isMe) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        {header}
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
      </SafeAreaView>
    );
  }

  if (!person || person.banned) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        {header}
        <Empty title="Profile not available" body="This person may have left Nooks Owl." />
      </SafeAreaView>
    );
  }

  const canChat = !!person.conversation_id || person.allow_card_chats !== false;
  const canRequest = person.open_to_calls && person.can_call && !requested;
  const details = [countryLabel(person.country), person.city, person.languages.length ? `Speaks ${person.languages.join(', ')}` : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      {header}
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32, gap: 16 }}>
        <View>
          <Animated.View style={{ height: 150, borderRadius: 20, overflow: 'hidden', backgroundColor: colors.fill, opacity: enter }}>
            {person.cover_path ? (
              <Image source={{ uri: profileImageUrl(person.cover_path)! }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
            ) : (
              <NightCover seed={person.id} />
            )}
          </Animated.View>
          <Animated.View
            style={{
              marginTop: -46, marginLeft: 16, alignSelf: 'flex-start', padding: 4, borderRadius: 50, backgroundColor: colors.bg,
              transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }],
            }}
          >
            <Avatar name={person.username} path={person.avatar_path} size={88} />
          </Animated.View>
        </View>
        <Animated.View style={{ gap: 16, opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }}>

        <View style={{ gap: 4, marginTop: -6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T variant="heading">{person.username}</T>
            <GenderAge gender={person.gender} age={person.age} size="large" />
          </View>
          {details ? <T variant="small" muted>{details}</T> : null}
          <PresenceLine person={person} />
        </View>

        {person.limited ? (
          <View style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: 16, backgroundColor: colors.card }}>
            <Icon name="user" size={20} color={colors.muted} />
            <T variant="small" muted style={{ flex: 1 }}>
              {person.username} keeps some personal details private. You’ll see them once you two are chatting.
            </T>
          </View>
        ) : null}
        {person.talk_about ? (
          <View style={{ gap: 4 }}>
            <T variant="small" muted>Wants to talk about</T>
            <Text style={{ fontFamily: fonts.displaySemi, fontSize: 22, lineHeight: 28, color: colors.text }}>“{person.talk_about}”</Text>
          </View>
        ) : null}
        {person.bio ? <T>{person.bio}</T> : null}
        {person.interests.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {person.interests.map((tag) => (
              <View key={tag} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.card }}>
                <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.text }}>{tag}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 10 }}>
          {canRequest ? (
            <Button title="Call request" color={colors.onCall} icon={<Icon name="phone" size={18} color={colors.onCall} />} onPress={requestCall} style={{ flex: 1, backgroundColor: colors.call }} />
          ) : null}
          {canChat ? (
            <Button
              kind="secondary"
              title={person.conversation_id ? 'Open chat' : 'Chat'}
              icon={<Icon name="message" size={18} color={colors.text} />}
              onPress={chat}
              style={{ flex: 1 }}
            />
          ) : null}
        </View>
        {requested ? <T variant="small" muted>Call request sent. We’ll ring you if they accept.</T> : null}

        <View style={{ gap: 10 }}>
          <T variant="label">Topics</T>
          {topics.length === 0 ? (
            <T variant="small" muted>No topics yet.</T>
          ) : (
            topics.map((t) => (
              <Pressable key={t.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/topic/[id]', params: { id: t.id } })}>
                <Card>
                  <T variant="topic">{t.body}</T>
                  <T variant="small" muted>
                    {[timeAgo(t.created_at), `${t.like_count} likes`, `${t.comment_count} comments`].join(' · ')}
                  </T>
                </Card>
              </Pressable>
            ))
          )}
        </View>
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}
