import { BricolageGrotesque_600SemiBold, BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import { Stack, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CallWatcher } from '../components/CallWatcher';
import { BookOwlSplash } from '../components/BookOwlSplash';
import { prepareAds } from '../lib/ads';
import { getPostHog, trackScreen } from '../lib/analytics';
import { AuthProvider } from '../lib/auth';
import { CreditsProvider } from '../lib/credits';
import { ThemeProvider, useTheme } from '../theme/ThemeProvider';

SplashScreen.preventAutoHideAsync().catch(() => {});

function AppShell() {
  const { colors, isDark } = useTheme();
  const [showOwl, setShowOwl] = useState(true);
  const done = useCallback(() => setShowOwl(false), []);

  // One screen view per page, by its route pattern (like /user/[id]), so no ids are sent.
  const segments = useSegments();
  const route = '/' + segments.filter((s) => !s.startsWith('(')).join('/');
  useEffect(() => {
    trackScreen(route);
  }, [route]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="topic/new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="topic/[id]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="gift/send" options={{ presentation: 'modal' }} />
        <Stack.Screen name="gift/[id]" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
        <Stack.Screen name="call/[id]" options={{ gestureEnabled: false, animation: 'fade' }} />
      </Stack>
      <CallWatcher />
      {showOwl ? <BookOwlSplash onDone={done} /> : null}
    </View>
  );
}

export default function RootLayout() {
  const [loaded] = useFonts({
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync().catch(() => {});
  }, [loaded]);

  useEffect(() => {
    // Ask for ad consent where needed, then start ads early so "watch an ad" is instant.
    prepareAds();
    // Start analytics early so "Application Opened" is counted (does nothing until the key is set).
    getPostHog();
  }, []);

  if (!loaded) return null;

  return (
    // Needed for swipe gestures (like swiping a chat to delete it).
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <AuthProvider>
            <CreditsProvider>
              <AppShell />
            </CreditsProvider>
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
