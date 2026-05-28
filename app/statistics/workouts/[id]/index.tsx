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
import { useFocusEffect, useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { supabase } from '@/lib/supabase';
import type { Workout, WorkoutExerciseWithExercise } from '@/lib/types';
import { colors, workoutCategoryColor } from '@/constants/colors';
import { isoDateBerlin, parseDbDate, todayBerlin } from '@/lib/date-utils';

interface CompletedRow {
  scheduled_date: string;
}

export default function WorkoutDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [workout, setWorkout] = useState<Workout | null>(null);
  const [exercises, setExercises] = useState<WorkoutExerciseWithExercise[]>([]);
  const [completed, setCompleted] = useState<CompletedRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!id) return;
    const [{ data: w, error: e1 }, { data: ex, error: e2 }, { data: ev, error: e3 }] = await Promise.all([
      supabase.from('workouts').select('*').eq('id', id).single(),
      supabase
        .from('workout_exercises')
        .select('*, exercise:exercises(*)')
        .eq('workout_id', id)
        .order('sort_order'),
      supabase
        .from('events')
        .select('scheduled_date')
        .eq('workout_id', id)
        .eq('status', 'completed')
        .order('scheduled_date', { ascending: true }),
    ]);
    if (e1) Alert.alert('Fehler', e1.message);
    if (e2) console.warn(e2);
    if (e3) console.warn(e3);
    setWorkout(w as Workout);
    setExercises((ex ?? []) as WorkoutExerciseWithExercise[]);
    setCompleted((ev ?? []) as CompletedRow[]);
  }, [id]);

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

  const stats = useMemo(() => {
    const dates = Array.from(new Set(completed.map((c) => c.scheduled_date))).sort();
    const total = dates.length;
    const last30Cutoff = Date.now() - 30 * 86400_000;
    const last30 = dates.filter((d) => new Date(`${d}T00:00:00Z`).getTime() >= last30Cutoff).length;
    const { current, best } = computeStreaks(dates);
    return { total, last30, current, best, lastDate: dates[dates.length - 1] ?? null };
  }, [completed]);

  if (loading || !workout) {
    return (
      <View className="flex-1 items-center justify-center bg-bg">
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }

  const main = exercises.filter((e) => !e.is_alternative);
  const accent = workoutCategoryColor(workout.category);

  return (
    <View className="flex-1 bg-bg">
      <Stack.Screen
        options={{
          headerTitle: '',
          headerStyle: { backgroundColor: colors.bg },
          headerShadowVisible: false,
          headerTintColor: colors.text,
        }}
      />
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        <View
          className="mb-4 rounded-2xl border-[0.5px] border-border bg-surface p-4"
          style={{ borderLeftColor: accent, borderLeftWidth: 3 }}
        >
          <Text className="text-heading-lg font-semibold text-text">{workout.name}</Text>
          {workout.location ? (
            <Text className="mt-1 text-small text-text-secondary">{workout.location}</Text>
          ) : null}
        </View>

        <View className="mb-4 flex-row flex-wrap gap-2">
          <Stat label="Gesamt" value={`${stats.total}×`} />
          <Stat label="30 Tage" value={`${stats.last30}×`} />
          <Stat label="Streak aktuell" value={`${stats.current}`} />
          <Stat label="Streak best" value={`${stats.best}`} />
        </View>

        {stats.lastDate ? (
          <Text className="mb-4 text-caption text-text-tertiary">
            Letztes Mal: {format(parseDbDate(stats.lastDate), 'EEEE d. MMMM', { locale: de })}
          </Text>
        ) : null}

        <Text className="mb-2 text-heading font-semibold text-text">Übungen</Text>
        {main.length === 0 ? (
          <Text className="rounded-xl border-[0.5px] border-border bg-surface px-3 py-3 text-small text-text-tertiary">
            Keine Übungen hinterlegt.
          </Text>
        ) : (
          main.map((it) => (
            <TouchableOpacity
              key={it.id}
              activeOpacity={0.7}
              onPress={() =>
                router.push({
                  pathname: '/statistics/workouts/[id]/exercise/[exId]',
                  params: { id: workout.id, exId: it.exercise_id },
                })
              }
              className="mb-2 flex-row items-center rounded-2xl border-[0.5px] border-border bg-surface px-4 py-3"
            >
              <View className="flex-1">
                <Text className="text-body text-text">{it.exercise.name}</Text>
                <Text className="text-caption text-text-tertiary">{formatSpec(it)}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
            </TouchableOpacity>
          ))
        )}
      </ScrollView>
    </View>
  );
}

function formatSpec(it: WorkoutExerciseWithExercise): string {
  const parts: string[] = [];
  if (it.sets && it.reps) parts.push(`${it.sets} × ${it.reps}`);
  else if (it.sets) parts.push(`${it.sets} Sätze`);
  else if (it.reps) parts.push(`${it.reps} Reps`);
  if (it.duration_sec) parts.push(`${it.duration_sec}s`);
  return parts.join(' · ');
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View className="rounded-xl border-[0.5px] border-border bg-surface px-3 py-2" style={{ minWidth: '22%' }}>
      <Text className="text-caption text-text-tertiary">{label}</Text>
      <Text className="mt-0.5 text-body font-semibold text-text">{value}</Text>
    </View>
  );
}

function computeStreaks(dates: string[]): { current: number; best: number } {
  if (dates.length === 0) return { current: 0, best: 0 };
  const set = new Set(dates);
  let best = 0;
  let run = 0;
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
  let current = 0;
  for (let t = todayMs; t >= oldestMs; t -= 86400_000) {
    const iso = isoDateBerlin(new Date(t));
    if (set.has(iso)) current++;
    else break;
  }
  return { current, best };
}
