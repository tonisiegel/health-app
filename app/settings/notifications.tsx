import { useCallback, useEffect, useState } from 'react';
import { View, Text, ScrollView, ActivityIndicator, TouchableOpacity, Alert } from 'react-native';
import { useFocusEffect, Stack } from 'expo-router';
import { supabase } from '@/lib/supabase';
import type { UserSettings } from '@/lib/types';
import { colors } from '@/constants/colors';

type NotifKey = keyof Pick<
  UserSettings,
  | 'notif_event_1h_before'
  | 'notif_event_at_time'
  | 'notif_problem_check_in'
  | 'notif_sleep_morning'
  | 'notif_weight_morning'
  | 'notif_water_evening'
  | 'notif_steps_evening'
  | 'notif_carry_over_morning'
>;

const ROWS: { key: NotifKey; label: string; hint?: string }[] = [
  { key: 'notif_event_1h_before', label: 'Ereignis-Reminder 1 h vorher' },
  { key: 'notif_event_at_time', label: 'Ereignis-Reminder zum Zeitpunkt' },
  {
    key: 'notif_problem_check_in',
    label: 'Problem-Check-in-Reminder',
    hint: 'Zeit wird pro Problem konfiguriert',
  },
  { key: 'notif_sleep_morning', label: 'Schlaf-Reminder (morgens)' },
  { key: 'notif_weight_morning', label: 'Gewicht-Reminder (morgens)' },
  { key: 'notif_water_evening', label: 'Wasser-Check (abends)' },
  { key: 'notif_steps_evening', label: 'Schritte-Reminder (abends)' },
  { key: 'notif_carry_over_morning', label: 'Auto-Übertrag-Hinweis (morgens)' },
];

export default function NotificationsSettingsScreen() {
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    await supabase.from('user_settings').upsert({ id: 1 }, { onConflict: 'id' });
    const { data, error } = await supabase
      .from('user_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();
    if (error) Alert.alert('Fehler', error.message);
    setSettings((data as UserSettings | null) ?? null);
  }, []);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      setLoading(true);
      load().finally(() => mounted && setLoading(false));
      return () => {
        mounted = false;
      };
    }, [load]),
  );

  async function toggle(key: NotifKey) {
    if (!settings) return;
    const next = !settings[key];
    setSettings({ ...settings, [key]: next }); // optimistic
    const { error } = await supabase
      .from('user_settings')
      .update({ [key]: next, updated_at: new Date().toISOString() })
      .eq('id', 1);
    if (error) {
      Alert.alert('Fehler', error.message);
      load();
    }
  }

  return (
    <View className="flex-1 bg-bg">
      <Stack.Screen
        options={{
          headerTitle: 'Push-Einstellungen',
          headerStyle: { backgroundColor: colors.bg },
          headerShadowVisible: false,
          headerTintColor: colors.text,
        }}
      />

      {loading || !settings ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.text} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
          <View className="mb-4 rounded-xl border-[0.5px] border-warning/40 bg-warning/10 px-4 py-3">
            <Text className="text-caption text-warning">
              Diese Schalter werden gespeichert, aber das tatsächliche Versenden von Push-Nachrichten
              kommt in Phase 6.
            </Text>
          </View>

          <View className="overflow-hidden rounded-2xl border-[0.5px] border-border bg-surface">
            {ROWS.map((row, i) => (
              <View
                key={row.key}
                className={`flex-row items-center px-4 py-3.5 ${i > 0 ? 'border-t-[0.5px] border-border' : ''}`}
              >
                <View className="flex-1 pr-3">
                  <Text className="text-body text-text">{row.label}</Text>
                  {row.hint ? (
                    <Text className="text-caption text-text-tertiary">{row.hint}</Text>
                  ) : null}
                </View>
                <TouchableOpacity
                  onPress={() => toggle(row.key)}
                  activeOpacity={0.7}
                  className={`h-7 w-12 justify-center rounded-full px-1 ${settings[row.key] ? 'bg-success' : 'bg-surface-elevated'}`}
                >
                  <View
                    className="h-5 w-5 rounded-full bg-bg"
                    style={{ alignSelf: settings[row.key] ? 'flex-end' : 'flex-start' }}
                  />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        </ScrollView>
      )}
    </View>
  );
}
