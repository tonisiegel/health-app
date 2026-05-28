import { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter, Stack } from 'expo-router';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { supabase } from '@/lib/supabase';
import type { Workout } from '@/lib/types';
import { colors, workoutCategoryColor } from '@/constants/colors';
import { isoDateBerlin, parseDbDate, todayBerlin } from '@/lib/date-utils';

interface CompletedRow {
  workout_id: string;
  scheduled_date: string;
}

interface WorkoutStat {
  workout: Workout;
  count30: number;
  currentStreak: number;
  bestStreak: number;
  lastDate: string | null;
}

export default function WorkoutsListScreen() {
  const router = useRouter();
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [completed, setCompleted] = useState<CompletedRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const last30Iso = isoDateBerlin(new Date(Date.now() - 30 * 86400_000));
    const [{ data: w, error: e1 }, { data: ev, error: e2 }] = await Promise.all([
      supabase.from('workouts').select('*').order('name'),
      supabase
        .from('events')
        .select('workout_id, scheduled_date')
        .eq('event_type', 'workout')
        .eq('status', 'completed')
        .gte('scheduled_date', last30Iso)
        .order('scheduled_date', { ascending: false }),
    ]);
    if (e1) Alert.alert('Fehler', e1.message);
    if (e2) console.warn(e2);
    setWorkouts((w ?? []) as Workout[]);
    setCompleted(((ev ?? []) as CompletedRow[]).filter((r) => r.workout_id != null));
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

  const stats: WorkoutStat[] = useMemo(() => {
    return workouts.map((w) => {
      const events = completed.filter((c) => c.workout_id === w.id);
      const dates = Array.from(new Set(events.map((e) => e.scheduled_date))).sort();
      const { current, best } = computeStreaks(dates);
      return {
        workout: w,
        count30: events.length,
        currentStreak: current,
        bestStreak: best,
        lastDate: dates.length > 0 ? dates[dates.length - 1] : null,
      };
    });
  }, [workouts, completed]);

  return (
    <View className="flex-1 bg-bg">
      <Stack.Screen
        options={{
          headerTitle: 'Workouts',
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
          <View className="mb-4 rounded-2xl border-[0.5px] border-border bg-surface p-4">
            <Text className="text-small text-text-secondary">Häufigkeit gesamt (30 Tage)</Text>
            {stats.length === 0 ? (
              <Text className="mt-3 text-small text-text-tertiary">Noch keine Workouts.</Text>
            ) : (
              <View className="mt-3 gap-2">
                {stats
                  .slice()
                  .sort((a, b) => b.count30 - a.count30)
                  .map((s) => {
                    const max = Math.max(1, ...stats.map((x) => x.count30));
                    const width = `${(s.count30 / max) * 100}%`;
                    return (
                      <View key={s.workout.id}>
                        <View className="flex-row items-center justify-between">
                          <Text className="text-small text-text">{s.workout.name}</Text>
                          <Text className="text-small text-text-tertiary">{s.count30}×</Text>
                        </View>
                        <View className="mt-1 h-2 overflow-hidden rounded-full bg-surface-elevated">
                          <View
                            style={{
                              height: '100%',
                              width: width as `${number}%`,
                              backgroundColor: workoutCategoryColor(s.workout.category),
                            }}
                          />
                        </View>
                      </View>
                    );
                  })}
              </View>
            )}
          </View>

          <Text className="mb-2 text-heading font-semibold text-text">Streaks</Text>
          <View className="mb-4 gap-2">
            {stats.map((s) => (
              <View
                key={s.workout.id}
                className="flex-row items-center justify-between rounded-xl border-[0.5px] border-border bg-surface px-3 py-3"
              >
                <Text className="flex-1 text-small text-text">{s.workout.name}</Text>
                <Text className="text-small text-text">
                  aktuell {s.currentStreak} · best {s.bestStreak}
                </Text>
              </View>
            ))}
            {stats.length === 0 ? (
              <Text className="rounded-xl border-[0.5px] border-border bg-surface px-3 py-3 text-small text-text-tertiary">
                Noch keine Daten.
              </Text>
            ) : null}
          </View>

          <Text className="mb-2 text-heading font-semibold text-text">Alle Workouts</Text>
          {stats.map((s) => (
            <TouchableOpacity
              key={s.workout.id}
              activeOpacity={0.7}
              onPress={() =>
                router.push({
                  pathname: '/statistics/workouts/[id]',
                  params: { id: s.workout.id },
                })
              }
              className="mb-2 flex-row items-center rounded-2xl border-[0.5px] border-border bg-surface px-4 py-3"
            >
              <View
                style={{
                  width: 3,
                  height: '100%',
                  alignSelf: 'stretch',
                  backgroundColor: workoutCategoryColor(s.workout.category),
                  borderRadius: 2,
                  marginRight: 12,
                }}
              />
              <View className="flex-1">
                <Text className="text-body font-medium text-text">{s.workout.name}</Text>
                <Text className="text-caption text-text-tertiary">
                  {s.count30}× in 30 Tagen
                  {s.lastDate
                    ? ` · zuletzt ${format(parseDbDate(s.lastDate), 'd. MMM', { locale: de })}`
                    : ''}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

// Berechnet aktuelle + Rekord-Streak aus einer ISO-Date-Liste (aufsteigend sortiert).
// Streak = aufeinanderfolgende Tage MIT Eintrag (Toleranz: jeder Tag mit einem
// completed-Event zählt). Lücken brechen die Streak.
function computeStreaks(dates: string[]): { current: number; best: number } {
  if (dates.length === 0) return { current: 0, best: 0 };
  const set = new Set(dates);
  let best = 0;
  let run = 0;
  // ältester Tag in dates
  const oldestMs = new Date(`${dates[0]}T00:00:00Z`).getTime();
  const todayMs = todayBerlin().getTime();
  for (let t = oldestMs; t <= todayMs; t += 86400_000) {
    const iso = isoDateBerlin(new Date(t));
    if (set.has(iso)) {
      run++;
      if (run > best) best = run;
    } else {
      run = 0;
    }
  }
  // current streak: rückwärts ab heute
  let current = 0;
  for (let t = todayMs; t >= oldestMs; t -= 86400_000) {
    const iso = isoDateBerlin(new Date(t));
    if (set.has(iso)) current++;
    else break;
  }
  return { current, best };
}
