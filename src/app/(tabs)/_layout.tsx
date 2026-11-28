import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useCallback, useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { Icon, type IconName } from '../../components/icons';
import { GlassBackground, TAB_OFF, USE_ISLAND, useIslandStyle } from '../../components/GlassTabBar';
import { getCallRequests, listConversations, listHootsForMe, unreadNotificationCount, unreadTopicNoteCount } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useRealtime } from '../../lib/useRealtime';
import { fonts } from '../../theme/colors';
import { useTheme } from '../../theme/ThemeProvider';
import { playSound } from '../../lib/sounds';

function useBadges(userId: string | undefined) {
  const [requests, setRequests] = useState(0);
  const [inbox, setInbox] = useState(0);
  const [alerts, setAlerts] = useState(0);

  const refresh = useCallback(async () => {
    if (!userId) return;
    try {
      const [r, convs, hoots, unread, notes] = await Promise.all([
        getCallRequests(),
        listConversations(),
        listHootsForMe().catch(() => []),
        // Until the notifications migration is run, this simply shows no badge.
        unreadNotificationCount().catch(() => 0),
        unreadTopicNoteCount().catch(() => 0),
      ]);
      setRequests(r.received.length);
      setAlerts(unread);
      // Message requests waiting for this user's answer.
      // plus people who hooted and are waiting for a hoot back, plus notes I haven't read.
      setInbox(convs.filter((c) => c.status === 'request' && c.created_by !== userId).length + hoots.length + notes);
    } catch {
      // badges are best-effort
    }
  }, [userId]);

  useEffect(() => {
    // Fetching on mount; state is only set after the network call resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
    // Live updates can drop quietly on phones (especially after the app was in the
    // background), so also check every 15 seconds while the app is open, and straight
    // away when it comes back to the front.
    let t: ReturnType<typeof setInterval> | null = setInterval(refresh, 15000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        refresh();
        if (!t) t = setInterval(refresh, 15000);
      } else if (t) {
        clearInterval(t);
        t = null;
      }
    });
    return () => {
      if (t) clearInterval(t);
      sub.remove();
    };
  }, [refresh]);

  useRealtime(
    'badges',
    [
      { table: 'call_requests' },
      { table: 'conversations' },
      { table: 'hoots', event: 'INSERT' },
      { table: 'notifications', filter: `user_id=eq.${userId}` },
      { table: 'topic_notes', filter: `to_id=eq.${userId}` },
    ],
    (p) => {
      if (p.table === 'hoots' && p.new?.to_id === userId) playSound('hoot');
      refresh();
    },
    !!userId,
  );
  return { requests, inbox, alerts };
}

export default function TabsLayout() {
  const { ready, session, profile } = useAuth();
  const { colors, isDark } = useTheme();
  const badges = useBadges(session?.user.id);
  const island = useIslandStyle();

  if (ready && !session) return <Redirect href="/welcome" />;
  if (ready && session && !profile) return <Redirect href="/onboarding" />;

  const icon = (name: IconName) =>
    function TabIcon({ color, focused }: { color: unknown; focused: boolean }) {
      return (
        <View style={{ alignItems: 'center' }}>
          {/* A small honey dot marks the tab you're on. */}
          {focused ? (
            <View style={{ position: 'absolute', top: -7, width: 5, height: 5, borderRadius: 3, backgroundColor: colors.accent }} />
          ) : null}
          <Icon name={name} color={typeof color === 'string' ? color : colors.muted} />
        </View>
      );
    };

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: USE_ISLAND ? colors.tabOn : colors.accentText,
        tabBarInactiveTintColor: USE_ISLAND && isDark ? TAB_OFF : colors.muted,
        tabBarStyle: island,
        tabBarBackground: USE_ISLAND ? () => <GlassBackground /> : undefined,
        tabBarLabelStyle: { fontFamily: fonts.bodySemi, fontSize: 11 },
        tabBarBadgeStyle: { backgroundColor: colors.accent, color: colors.onAccent, fontFamily: fonts.bodyBold, fontSize: 11 },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Topics', tabBarIcon: icon('mic') }} />
      {/* People holds both Discover and Requests; its badge counts call requests waiting for me. */}
      <Tabs.Screen name="people" options={{ title: 'People', tabBarIcon: icon('people'), tabBarBadge: badges.requests || undefined }} />
      <Tabs.Screen name="inbox" options={{ title: 'Inbox', tabBarIcon: icon('chat'), tabBarBadge: badges.inbox || undefined }} />
      <Tabs.Screen name="alerts" options={{ title: 'Alerts', tabBarIcon: icon('bell'), tabBarBadge: badges.alerts || undefined }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: icon('user') }} />
    </Tabs>
  );
}
