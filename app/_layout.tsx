import '../global.css';
import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View, ActivityIndicator } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { colors } from '@/constants/colors';

export const unstable_settings = {
  anchor: '(tabs)',
};

function RootNavigator() {
  const { session, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    const inAuthGroup = segments[0] === '(auth)';

    if (!session && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (session && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [session, loading, segments, router]);

  useEffect(() => {
    if (!session) return;
    // Erst Events für die nächsten 14 Tage generieren, dann verpasste Events von gestern auf heute ziehen.
    (async () => {
      const { error: genErr } = await supabase.rpc('generate_events', { days_ahead: 14 });
      if (genErr) console.warn('generate_events failed:', genErr.message);
      const { error: carryErr } = await supabase.rpc('carry_over_unfinished_events');
      if (carryErr) console.warn('carry_over_unfinished_events failed:', carryErr.message);
    })();
  }, [session]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-bg">
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="event/[id]" options={{ headerShown: true, title: '' }} />
      <Stack.Screen name="problem/[id]" options={{ headerShown: true, title: '' }} />
      <Stack.Screen name="settings/problems" options={{ headerShown: true, title: 'Probleme verwalten' }} />
      <Stack.Screen name="settings/supplements" options={{ headerShown: true, title: 'Supplements verwalten' }} />
      <Stack.Screen name="settings/goals" options={{ headerShown: true, title: 'Tagesziele' }} />
      <Stack.Screen name="settings/workouts" options={{ headerShown: true, title: 'Workouts' }} />
      <Stack.Screen name="settings/activities" options={{ headerShown: true, title: 'Externe Aktivitäten' }} />
      <Stack.Screen name="settings/exercises" options={{ headerShown: true, title: 'Übungs-Katalog' }} />
      <Stack.Screen name="settings/schedule" options={{ headerShown: true, title: 'Wochenplan' }} />
      <Stack.Screen name="settings/notifications" options={{ headerShown: true, title: 'Push-Einstellungen' }} />
      <Stack.Screen name="statistics/sleep" options={{ headerShown: true, title: 'Schlaf' }} />
      <Stack.Screen name="statistics/weight" options={{ headerShown: true, title: 'Gewicht' }} />
      <Stack.Screen name="statistics/water" options={{ headerShown: true, title: 'Wasser' }} />
      <Stack.Screen name="statistics/steps" options={{ headerShown: true, title: 'Schritte' }} />
      <Stack.Screen name="statistics/workouts" options={{ headerShown: true, title: 'Workouts' }} />
      <Stack.Screen name="statistics/workouts/[id]" options={{ headerShown: true, title: '' }} />
      <Stack.Screen
        name="statistics/workouts/[id]/exercise/[exId]"
        options={{ headerShown: true, title: '' }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaProvider>
        <AuthProvider>
          <RootNavigator />
          <StatusBar style="light" />
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
