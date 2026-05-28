import { useCallback, useMemo, useState } from 'react';
import { View, Text, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { useFocusEffect, useLocalSearchParams, Stack } from 'expo-router';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { supabase } from '@/lib/supabase';
import type { Exercise, EventExerciseLog, AppEvent } from '@/lib/types';
import { colors } from '@/constants/colors';
import { isoDateBerlin, parseDbDate, todayBerlin } from '@/lib/date-utils';
import { BarChart, type BarDatum } from '@/components/statistics/BarChart';
import { RangePicker, type Range } from '@/components/statistics/RangePicker';

interface JoinedLog {
  log: EventExerciseLog;
  event_date: string;
}

export default function ExerciseDetailScreen() {
  const { id, exId } = useLocalSearchParams<{ id: string; exId: string }>();
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [logs, setLogs] = useState<JoinedLog[]>([]);
  const [range, setRange] = useState<Range>(30);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!id || !exId) return;
    // 1. Übung laden
    const { data: ex, error: e0 } = await supabase
      .from('exercises')
      .select('*')
      .eq('id', exId)
      .single();
    if (e0) Alert.alert('Fehler', e0.message);
    setExercise(ex as Exercise);

    // 2. Events dieses Workouts laden (completed) und Logs joinen
    const fromIso = range === 'all' ? null : isoDateBerlin(new Date(Date.now() - range * 86400_000));
    let evQ = supabase
      .from('events')
      .select('id, scheduled_date')
      .eq('workout_id', id)
      .eq('status', 'completed')
      .order('scheduled_date', { ascending: true });
    if (fromIso) evQ = evQ.gte('scheduled_date', fromIso);
    const { data: events, error: e1 } = await evQ;
    if (e1) Alert.alert('Fehler', e1.message);
    const evRows = (events ?? []) as Pick<AppEvent, 'id' | 'scheduled_date'>[];
    if (evRows.length === 0) {
      setLogs([]);
      return;
    }
    const evIds = evRows.map((e) => e.id);
    const { data: logRows, error: e2 } = await supabase
      .from('event_exercise_logs')
      .select('*')
      .eq('exercise_id', exId)
      .in('event_id', evIds);
    if (e2) Alert.alert('Fehler', e2.message);
    const dateById = new Map(evRows.map((e) => [e.id, e.scheduled_date]));
    const joined: JoinedLog[] = ((logRows ?? []) as EventExerciseLog[]).map((l) => ({
      log: l,
      event_date: dateById.get(l.event_id) ?? '',
    }));
    setLogs(joined);
  }, [id, exId, range]);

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

  // Pro Session (Event) den max Gewicht (oder, wenn null, max Reps) ermitteln
  const sessionStats = useMemo(() => {
    const byEvent = new Map<string, { date: string; maxWeight: number | null; maxReps: number | null; sets: EventExerciseLog[] }>();
    for (const j of logs) {
      if (j.log.is_skipped) continue;
      const entry = byEvent.get(j.log.event_id) ?? {
        date: j.event_date,
        maxWeight: null,
        maxReps: null,
        sets: [],
      };
      entry.sets.push(j.log);
      if (j.log.weight_kg != null) {
        const w = Number(j.log.weight_kg);
        if (entry.maxWeight == null || w > entry.maxWeight) entry.maxWeight = w;
      }
      if (j.log.reps_done != null) {
        if (entry.maxReps == null || j.log.reps_done > entry.maxReps) entry.maxReps = j.log.reps_done;
      }
      byEvent.set(j.log.event_id, entry);
    }
    return Array.from(byEvent.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [logs]);

  // Bar-Chart: ein Bar pro Session (chronologisch). Y = max Gewicht oder, falls
  // alle Sessions weight_kg=null haben, max Reps.
  const usingReps = sessionStats.length > 0 && sessionStats.every((s) => s.maxWeight == null);
  const chartData: BarDatum[] = sessionStats.map((s) => ({
    label: format(parseDbDate(s.date), sessionStats.length <= 14 ? 'd.M.' : 'd.M.', { locale: de }),
    value: usingReps ? s.maxReps : s.maxWeight,
  }));

  const unit = usingReps ? '' : ' kg';

  return (
    <View className="flex-1 bg-bg">
      <Stack.Screen
        options={{
          headerTitle: exercise?.name ?? '',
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
          <Text className="mb-2 text-small text-text-secondary">
            {usingReps ? 'Max Reps pro Session' : 'Max Gewicht pro Session'}
          </Text>
          <RangePicker value={range} onChange={setRange} />
          <View className="mt-3">
            <BarChart
              data={chartData}
              color={colors.strength}
              height={220}
              unit={unit}
              emptyHint="Noch keine Logs für diese Übung"
            />
          </View>

          <Text className="mb-2 mt-6 text-small text-text-secondary">Sessions</Text>
          {sessionStats.length === 0 ? (
            <Text className="rounded-xl border-[0.5px] border-border bg-surface px-3 py-3 text-small text-text-tertiary">
              Noch keine Sessions im Zeitraum.
            </Text>
          ) : (
            sessionStats
              .slice()
              .reverse()
              .map((s) => (
                <View
                  key={s.date}
                  className="mb-2 rounded-2xl border-[0.5px] border-border bg-surface px-4 py-3"
                >
                  <View className="flex-row items-center justify-between">
                    <Text className="text-small font-semibold text-text">
                      {format(parseDbDate(s.date), 'EEE d. MMM yyyy', { locale: de })}
                    </Text>
                    <Text className="text-small text-text">
                      {s.maxWeight != null ? `${s.maxWeight.toFixed(1)} kg` : ''}
                      {s.maxReps != null ? ` · ${s.maxReps} Reps` : ''}
                    </Text>
                  </View>
                  <View className="mt-2 gap-1">
                    {s.sets
                      .slice()
                      .sort((a, b) => a.set_number - b.set_number)
                      .map((l) => (
                        <Text key={l.id} className="text-caption text-text-tertiary">
                          Satz {l.set_number}:{' '}
                          {l.reps_done != null ? `${l.reps_done} Reps` : ''}
                          {l.weight_kg != null ? ` · ${Number(l.weight_kg).toFixed(1)} kg` : ''}
                          {l.duration_sec != null ? ` · ${l.duration_sec}s` : ''}
                          {l.rpe != null ? ` · RPE ${l.rpe}` : ''}
                        </Text>
                      ))}
                  </View>
                </View>
              ))
          )}
        </ScrollView>
      )}
    </View>
  );
}
