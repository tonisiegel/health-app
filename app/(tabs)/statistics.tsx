import { useCallback, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { supabase } from '@/lib/supabase';
import type {
  SleepLog,
  WeightLog,
  WaterLog,
  StepsLog,
  Problem,
  Symptom,
  SymptomLogSession,
  SymptomLogValue,
  UserSettings,
  AppEvent,
} from '@/lib/types';
import { colors } from '@/constants/colors';
import { isoDateBerlin, todayBerlin } from '@/lib/date-utils';
import { OverviewCard } from '@/components/statistics/OverviewCard';
import { SymptomMiniTrend } from '@/components/SymptomMiniTrend';

export default function StatisticsScreen() {
  const router = useRouter();
  const [sleep, setSleep] = useState<SleepLog[]>([]);
  const [weight, setWeight] = useState<WeightLog[]>([]);
  const [water, setWater] = useState<WaterLog[]>([]);
  const [steps, setSteps] = useState<StepsLog[]>([]);
  const [workoutsCount, setWorkoutsCount] = useState(0);
  const [workoutsLast30, setWorkoutsLast30] = useState(0);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [symptoms, setSymptoms] = useState<Symptom[]>([]);
  const [sessions, setSessions] = useState<SymptomLogSession[]>([]);
  const [values, setValues] = useState<SymptomLogValue[]>([]);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const todayMs = Date.now();
    const last30Iso = isoDateBerlin(new Date(todayMs - 30 * 86400_000));
    const last7Iso = isoDateBerlin(new Date(todayMs - 7 * 86400_000));
    const sevenDaysAgoTs = new Date(todayMs - 7 * 86400_000).toISOString();

    const [
      { data: sl },
      { data: wl },
      { data: wal },
      { data: stl },
      { data: wAll },
      { data: wDone },
      { data: prob },
      { data: sym },
      { data: sess },
      { data: us },
    ] = await Promise.all([
      supabase.from('sleep_logs').select('*').gte('sleep_date', last30Iso).order('sleep_date'),
      supabase.from('weight_logs').select('*').gte('logged_date', last30Iso).order('logged_date'),
      supabase.from('water_logs').select('*').gte('logged_date', last7Iso).order('logged_date'),
      supabase.from('steps_logs').select('*').gte('logged_date', last7Iso).order('logged_date'),
      supabase.from('workouts').select('id').eq('is_active', true),
      supabase
        .from('events')
        .select('id, scheduled_date, status, event_type, workout_id')
        .eq('event_type', 'workout')
        .eq('status', 'completed')
        .gte('scheduled_date', last30Iso),
      supabase.from('problems').select('*').eq('status', 'active').order('sort_order'),
      supabase.from('symptoms').select('*').eq('is_active', true).order('sort_order'),
      supabase
        .from('symptom_log_sessions')
        .select('*')
        .gte('logged_at', sevenDaysAgoTs)
        .order('logged_at', { ascending: false }),
      supabase.from('user_settings').select('*').eq('id', 1).maybeSingle(),
    ]);

    setSleep((sl ?? []) as SleepLog[]);
    setWeight((wl ?? []) as WeightLog[]);
    setWater((wal ?? []) as WaterLog[]);
    setSteps((stl ?? []) as StepsLog[]);
    setWorkoutsCount(((wAll ?? []) as { id: string }[]).length);
    setWorkoutsLast30(((wDone ?? []) as AppEvent[]).length);
    setProblems((prob ?? []) as Problem[]);
    setSymptoms((sym ?? []) as Symptom[]);
    const sessionList = (sess ?? []) as SymptomLogSession[];
    setSessions(sessionList);
    setSettings((us as UserSettings | null) ?? null);

    if (sessionList.length > 0) {
      const { data: vals } = await supabase
        .from('symptom_log_values')
        .select('*')
        .in('session_id', sessionList.map((s) => s.id));
      setValues((vals ?? []) as SymptomLogValue[]);
    } else {
      setValues([]);
    }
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

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  if (loading) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 items-center justify-center bg-bg">
        <ActivityIndicator color={colors.text} />
      </SafeAreaView>
    );
  }

  const last7DayKeys = lastNDayIsos(7);
  const sleepBy = byDate(sleep, (e) => e.sleep_date);
  const weightBy = byDate(weight, (e) => e.logged_date);
  const waterBy = byDate(water, (e) => e.logged_date);
  const stepsBy = byDate(steps, (e) => e.logged_date);
  const last30DayKeys = lastNDayIsos(30);

  // Schlaf: 7 Tage Sparkline + Ø
  const sleepSpark = last7DayKeys.map((k) => {
    const l = sleepBy.get(k);
    return l?.duration_min != null ? l.duration_min / (10 * 60) : null; // normalisiert ggü. 10h
  });
  const sleepWithValue = sleep.filter((s) => s.duration_min != null);
  const sleepAvgH = sleepWithValue.length > 0
    ? (sleepWithValue.reduce((a, b) => a + (b.duration_min ?? 0), 0) / sleepWithValue.length / 60).toFixed(1)
    : '–';

  // Gewicht: 30 Tage, aktueller vs. erster
  const weightSpark = last30DayKeys.map((k) => {
    const e = weightBy.get(k);
    return e?.weight_kg != null ? Number(e.weight_kg) : null;
  });
  const normWeight = normalizeForSpark(weightSpark);
  const weightLatest = weight.length > 0 ? Number(weight[weight.length - 1].weight_kg) : null;
  const weightFirst = weight.length > 0 ? Number(weight[0].weight_kg) : null;
  const weightDelta =
    weightLatest != null && weightFirst != null ? weightLatest - weightFirst : null;

  // Wasser: 7 Tage gegen Tagesziel
  const waterGoal = settings?.water_goal_ml ?? 2500;
  const waterSpark = last7DayKeys.map((k) => {
    const e = waterBy.get(k);
    return e?.amount_ml != null ? Math.min(1, e.amount_ml / waterGoal) : null;
  });
  const waterAvgPct = avgOf(waterSpark.filter((v): v is number => v != null));

  // Schritte: 7 Tage gegen Tagesziel
  const stepsGoal = settings?.steps_goal ?? 8000;
  const stepsSpark = last7DayKeys.map((k) => {
    const e = stepsBy.get(k);
    return e?.steps != null ? Math.min(1, e.steps / stepsGoal) : null;
  });
  const stepsAvg =
    steps.length > 0 ? Math.round(steps.reduce((a, b) => a + b.steps, 0) / steps.length) : 0;

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-bg">
      <View className="px-5 pb-3 pt-2">
        <Text className="text-small text-text-secondary">Auswertung</Text>
        <Text className="mt-0.5 text-heading-lg font-semibold text-text">Statistik</Text>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32, paddingTop: 8 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.textSecondary}
            colors={[colors.text]}
          />
        }
      >
        {/* Workouts (volle Breite) */}
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => router.push({ pathname: '/statistics/workouts' as never })}
          className="mb-3 rounded-2xl border-[0.5px] border-border bg-surface p-4"
        >
          <View className="flex-row items-center justify-between">
            <Text className="text-small text-text-secondary">Workouts</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
          </View>
          <View className="mt-2 flex-row items-end justify-between">
            <View>
              <Text className="text-heading-lg font-semibold text-text">{workoutsLast30}</Text>
              <Text className="text-caption text-text-tertiary">letzte 30 Tage</Text>
            </View>
            <View className="items-end">
              <Text className="text-body text-text">{workoutsCount} aktiv</Text>
              <Text className="text-caption text-text-tertiary">Programme</Text>
            </View>
          </View>
        </TouchableOpacity>

        {/* 2-Spalten-Grid */}
        <View className="flex-row flex-wrap justify-between">
          <OverviewCard
            title="Schlaf"
            value={`${sleepAvgH} h`}
            subtitle="Ø letzte 7 Tage"
            sparkline={sleepSpark}
            color={colors.sleep}
            onPress={() => router.push('/statistics/sleep')}
            icon="bed-outline"
          />
          <OverviewCard
            title="Gewicht"
            value={weightLatest != null ? `${weightLatest.toFixed(1)} kg` : '–'}
            subtitle={
              weightDelta != null
                ? `${weightDelta >= 0 ? '+' : ''}${weightDelta.toFixed(1)} kg in 30T`
                : 'noch kein Verlauf'
            }
            sparkline={normWeight}
            color={colors.weight}
            onPress={() => router.push('/statistics/weight')}
            icon="scale-outline"
          />
          <OverviewCard
            title="Wasser"
            value={`${Math.round(waterAvgPct * 100)} %`}
            subtitle={`Ø Zielerfüllung 7T`}
            sparkline={waterSpark}
            color={colors.water}
            onPress={() => router.push('/statistics/water')}
            icon="water-outline"
          />
          <OverviewCard
            title="Schritte"
            value={`${stepsAvg.toLocaleString('de-DE')}`}
            subtitle="Ø Schritte 7T"
            sparkline={stepsSpark}
            color={colors.steps}
            onPress={() => router.push('/statistics/steps')}
            icon="footsteps-outline"
          />
        </View>

        {problems.length > 0 ? (
          <>
            <Text className="mb-2 mt-2 text-heading font-semibold text-text">Aktive Probleme</Text>
            {problems.map((p) => {
              const probSymptoms = symptoms.filter((s) => s.problem_id === p.id);
              const probSessions = sessions.filter((s) => s.problem_id === p.id);
              return (
                <TouchableOpacity
                  key={p.id}
                  activeOpacity={0.7}
                  onPress={() => router.push({ pathname: '/problem/[id]', params: { id: p.id } })}
                  className="mb-3 rounded-2xl border-[0.5px] border-border bg-surface p-4"
                >
                  <View className="flex-row items-center justify-between">
                    <Text className="text-body font-medium text-text">{p.name}</Text>
                    <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
                  </View>
                  {probSymptoms.length === 0 ? (
                    <Text className="mt-2 text-caption text-text-tertiary">keine Symptome</Text>
                  ) : (
                    probSymptoms.map((s) => {
                      const points = build7DayTrend(s.id, probSessions, values);
                      return (
                        <View key={s.id} className="mt-3 flex-row items-center gap-3">
                          <Text className="flex-1 text-small text-text-secondary" numberOfLines={1}>
                            {s.name}
                          </Text>
                          <View style={{ flex: 1.2 }}>
                            <SymptomMiniTrend symptom={s} points={points} maxHeight={20} />
                          </View>
                        </View>
                      );
                    })
                  )}
                </TouchableOpacity>
              );
            })}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function lastNDayIsos(n: number): string[] {
  const todayMs = todayBerlin().getTime();
  const list: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    list.push(isoDateBerlin(new Date(todayMs - i * 86400_000)));
  }
  return list;
}

function byDate<T>(rows: T[], key: (r: T) => string): Map<string, T> {
  const m = new Map<string, T>();
  for (const r of rows) m.set(key(r), r); // letzter gewinnt
  return m;
}

function avgOf(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function normalizeForSpark(values: (number | null)[]): (number | null)[] {
  const nums = values.filter((v): v is number => v != null);
  if (nums.length < 2) return values.map(() => null);
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const span = Math.max(0.0001, max - min);
  return values.map((v) => (v != null ? (v - min) / span : null));
}

function build7DayTrend(
  symptomId: string,
  sessions: SymptomLogSession[],
  values: SymptomLogValue[],
): { value_numeric?: number | null; value_bool?: boolean | null }[] {
  const todayMs = Date.now();
  const days: { value_numeric?: number | null; value_bool?: boolean | null }[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const dayMs = todayMs - offset * 86400_000;
    const dayIso = new Date(dayMs).toISOString().slice(0, 10);
    const sessionsThatDay = sessions.filter((s) => s.logged_at.slice(0, 10) === dayIso);
    let point: { value_numeric?: number | null; value_bool?: boolean | null } = {};
    for (const sess of sessionsThatDay) {
      const v = values.find((vv) => vv.session_id === sess.id && vv.symptom_id === symptomId);
      if (v) {
        point = { value_numeric: v.value_numeric, value_bool: v.value_bool };
        break;
      }
    }
    days.push(point);
  }
  return days;
}
