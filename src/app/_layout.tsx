import { Inter_300Light, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { Stack, router, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { Alert, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Native from '../../modules/spin-pip';
import { getDb } from '../db';
import { formatDuration } from '../lib/scale';
import { useSession } from '../store/session';
import { Icon } from '../ui/Icon';
import { Text } from '../ui/Text';
import { useTheme } from '../ui/theme';

void SplashScreen.preventAutoHideAsync();
getDb(); // open + migrate before first render

export default function RootLayout() {
  const { c, isDark } = useTheme();
  const [loaded] = useFonts({ Inter_300Light, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(c.bg);
  }, [c.bg]);

  useEffect(() => {
    if (loaded) void SplashScreen.hideAsync();
  }, [loaded]);

  // Pick up a ride left behind by a crash, or One UI killing the app.
  useEffect(() => {
    if (!loaded) return;
    const ask = useSession.getState().checkRestore();
    if (ask) {
      const resolve = useSession.getState().resolveRestore;
      Alert.alert(
        'Unfinished ride',
        `Cadence was closed ${formatDuration(Math.round(ask.gapMs / 1000))} ago in the middle of a ride. Resume treats that time as a pause.`,
        [
          { text: 'Discard', style: 'destructive', onPress: () => resolve('discard', ask) },
          { text: 'End & save', onPress: () => resolve('end', ask) },
          {
            text: 'Resume',
            style: 'cancel',
            onPress: () => {
              resolve('resume', ask);
              router.navigate('/session');
            },
          },
        ],
        { cancelable: false },
      );
    }
    // Resume the ride when it's still on.
    else if (useSession.getState().active) router.navigate('/session');
  }, [loaded]);

  // When a ride is saved (finished or ended), open its summary wherever the user is.
  const lastSavedId = useSession((s) => s.lastSavedId);
  const pathname = usePathname();
  useEffect(() => {
    if (lastSavedId == null || !loaded) return;
    const href = `/summary/${lastSavedId}` as const;
    if (pathname === '/session') router.replace(href);
    else router.push(href);
    useSession.setState({ lastSavedId: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastSavedId, loaded]);

  const inPip = Native.usePipMode();
  const riding = useSession((s) => s.active != null);

  if (!loaded) return null;

  return (
    <SafeAreaProvider>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'slide_from_right' }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="session" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
        <Stack.Screen name="summary/[id]" options={{ animation: 'slide_from_bottom' }} />
      </Stack>
      {inPip && !riding ? (
        // The ride ended while floating: show a calm "done" card instead of a shrunken summary.
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: 8 }}>
          <Icon name="check" size={32} color={c.accent} />
          <Text weight="semibold" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 16, lineHeight: 20, marginTop: 4 }}>
            Ride complete
          </Text>
          <Text color="secondary" numberOfLines={1} style={{ fontSize: 11, lineHeight: 14 }}>
            Open Cadence for the summary
          </Text>
        </View>
      ) : null}
    </SafeAreaProvider>
  );
}
