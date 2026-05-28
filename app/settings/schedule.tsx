import { useCallback, useState } from 'react';
import { View, Text, ScrollView, ActivityIndicator, TouchableOpacity, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter, Stack, type Href } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { colors, workoutCategoryColor } from '@/constants/colors';
import { formatTime } from '@/lib/date-utils';
import type { WorkoutCategory } from '@/lib/types';

// DB: 0=Mo … 6=So
const DAY_NAMES = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

interface ScheduleRow {
  id: string;
  day_of_week: number;
  default_time: string | null;
  workout_id: string | null;
  external_activity_id: string | null;
  workout: { name: string; category: WorkoutCategory } | null;
  external_activity: { name: string; color: string | null } | null;
}

export default function ScheduleScreen() {
  const router = useRouter();
  const [rows, setRows] = useState<ScheduleRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('weekly_schedule')
      .select(
        'id, day_of_week, default_time, workout_id, external_activity_id, workout:workouts(name, category), external_activity:external_activity_types(name, color)',
      )
      .eq('is_active', true)
      .order('day_of_week')
      .order('default_time', { nullsFirst: true });
    if (error) Alert.alert('Fehler', error.message);
    setRows((data ?? []) as unknown as ScheduleRow[]);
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

  return (
    <View className="flex-1 bg-bg">
      <Stack.Screen
        options={{
          headerTitle: 'Wochenplan',
          headerStyle: { backgroundColor: colors.bg },
          headerShadowVisible: false,
          headerTintColor: colors.text,
        }}
      />

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.text} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
          <Text className="mb-4 text-caption text-text-tertiary">
            Feste Wochenstruktur. Workouts/Aktivitäten werden in ihren jeweiligen Verwaltungs-Screens
            bearbeitet.
          </Text>
          {DAY_NAMES.map((dayName, day) => {
            const dayRows = rows.filter((r) => r.day_of_week === day);
            return (
              <View key={day} className="mb-4">
                <Text className="mb-2 text-small font-semibold text-text-secondary">{dayName}</Text>
                {dayRows.length === 0 ? (
                  <Text className="rounded-xl border-[0.5px] border-border bg-surface px-4 py-3 text-small text-text-tertiary">
                    frei
                  </Text>
                ) : (
                  dayRows.map((r) => {
                    const isWorkout = !!r.workout_id;
                    const name = r.workout?.name ?? r.external_activity?.name ?? '—';
                    const accent = isWorkout
                      ? workoutCategoryColor(r.workout?.category)
                      : r.external_activity?.color ?? colors.activityDefault;
                    return (
                      <TouchableOpacity
                        key={r.id}
                        activeOpacity={0.7}
                        onPress={() =>
                          router.push(
                            (isWorkout ? '/settings/workouts' : '/settings/activities') as Href,
                          )
                        }
                        className="mb-2 flex-row items-center rounded-2xl border-[0.5px] border-border bg-surface px-4 py-3"
                      >
                        <View
                          style={{
                            width: 3,
                            alignSelf: 'stretch',
                            backgroundColor: accent,
                            borderRadius: 2,
                            marginRight: 12,
                          }}
                        />
                        <View className="flex-1">
                          <Text className="text-body text-text">{name}</Text>
                          <Text className="text-caption text-text-tertiary">
                            {isWorkout ? 'Workout' : 'Aktivität'}
                            {r.default_time ? ` · ${formatTime(r.default_time)}` : ''}
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
                      </TouchableOpacity>
                    );
                  })
                )}
              </View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}
