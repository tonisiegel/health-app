import { useCallback, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { subDays } from 'date-fns';
import { supabase } from '@/lib/supabase';
import type {
  SleepLog,
  WeightLog,
  WaterLog,
  StepsLog,
  Supplement,
  SupplementLog,
  UserSettings,
} from '@/lib/types';
import { colors } from '@/constants/colors';
import { todayBerlin, formatHeader, isoDateBerlin } from '@/lib/date-utils';
import { SleepCard } from '@/components/stats/SleepCard';
import { WeightCard } from '@/components/stats/WeightCard';
import { WaterCard } from '@/components/stats/WaterCard';
import { StepsCard } from '@/components/stats/StepsCard';
import { SupplementsCard } from '@/components/stats/SupplementsCard';

const DEFAULT_WATER_GOAL = 2500;
const DEFAULT_STEPS_GOAL = 8000;

export default function StatsScreen() {
  const router = useRouter();
  const today = todayBerlin();
  const header = formatHeader(today);
  const todayIso = isoDateBerlin();
  const yesterdayIso = isoDateBerlin(subDays(today, 1));

  const [sleep, setSleep] = useState<SleepLog | null>(null);
  const [sleepHasYesterday, setSleepHasYesterday] = useState(false);
  const [weight, setWeight] = useState<WeightLog | null>(null);
  const [water, setWater] = useState<WaterLog | null>(null);
  const [steps, setSteps] = useState<StepsLog | null>(null);
  const [supplements, setSupplements] = useState<Supplement[]>([]);
  const [supplementLogs, setSupplementLogs] = useState<SupplementLog[]>([]);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [
      { data: sl, error: e1 },
      { data: wl, error: e2 },
      { data: wal, error: e3 },
      { data: stl, error: e4 },
      { data: sup, error: e5 },
      { data: slog, error: e6 },
      { data: us, error: e7 },
    ] = await Promise.all([
      supabase.from('sleep_logs').select('*').order('sleep_date', { ascending: false }).limit(2),
      supabase
        .from('weight_logs')
        .select('*')
        .order('logged_date', { ascending: false })
        .order('time_of_day', { ascending: false })
        .limit(1),
      supabase.from('water_logs').select('*').eq('logged_date', todayIso).maybeSingle(),
      supabase.from('steps_logs').select('*').eq('logged_date', todayIso).maybeSingle(),
      supabase.from('supplements').select('*').eq('is_active', true).order('sort_order').order('name'),
      supabase.from('supplement_logs').select('*').eq('logged_date', todayIso),
      supabase.from('user_settings').select('*').eq('id', 1).maybeSingle(),
    ]);

    if (e1) console.warn(e1);
    if (e2) console.warn(e2);
    if (e3) console.warn(e3);
    if (e4) console.warn(e4);
    if (e5) console.warn(e5);
    if (e6) console.warn(e6);
    if (e7) console.warn(e7);

    const sleeps = (sl ?? []) as SleepLog[];
    setSleep(sleeps[0] ?? null);
    setSleepHasYesterday(sleeps.some((s) => s.sleep_date === yesterdayIso));
    setWeight(((wl ?? []) as WeightLog[])[0] ?? null);
    setWater((wal as WaterLog | null) ?? null);
    setSteps((stl as StepsLog | null) ?? null);
    setSupplements((sup ?? []) as Supplement[]);
    setSupplementLogs((slog ?? []) as SupplementLog[]);
    setSettings((us as UserSettings | null) ?? null);
  }, [todayIso, yesterdayIso]);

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

  function setLocalSupplementToggle(supplementId: string, optimisticLog: SupplementLog | null) {
    setSupplementLogs((prev) => {
      const without = prev.filter((l) => l.supplement_id !== supplementId);
      return optimisticLog ? [...without, optimisticLog] : without;
    });
  }

  // Wasser-Card aktualisiert sich optimistisch lokal; bei DB-Fehler wird neu geladen.
  function setLocalWater(newAmount: number) {
    setWater((prev) =>
      prev
        ? { ...prev, amount_ml: newAmount, updated_at: new Date().toISOString() }
        : {
            id: 'temp',
            logged_date: todayIso,
            amount_ml: newAmount,
            updated_at: new Date().toISOString(),
            created_at: new Date().toISOString(),
          },
    );
  }

  const waterGoal = settings?.water_goal_ml ?? DEFAULT_WATER_GOAL;
  const stepsGoal = settings?.steps_goal ?? DEFAULT_STEPS_GOAL;

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-bg">
      <View className="flex-row items-end justify-between px-5 pb-3 pt-2">
        <View>
          <Text className="text-small text-text-secondary">Heute</Text>
          <Text className="mt-0.5 text-heading-lg font-semibold text-text">{header.full}</Text>
        </View>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => router.push('/settings/goals')}
          className="h-9 w-9 items-center justify-center rounded-full border-[0.5px] border-border bg-surface"
          accessibilityLabel="Tagesziele bearbeiten"
        >
          <Ionicons name="options-outline" size={18} color={colors.text} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.text} />
        </View>
      ) : (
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
          <SleepCard
            latest={sleep}
            todayEntryMissing={!sleepHasYesterday}
            onSaved={load}
          />
          <WeightCard latest={weight} onSaved={load} />
          <WaterCard
            amountMl={water?.amount_ml ?? 0}
            goalMl={waterGoal}
            onChange={setLocalWater}
            onError={load}
          />
          <StepsCard today={steps} goal={stepsGoal} onSaved={load} />

          <SectionHeader title="Supplements">
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => router.push('/settings/supplements')}
              className="flex-row items-center gap-1 rounded-full bg-surface px-3 py-1.5"
            >
              <Ionicons name="options-outline" size={14} color={colors.text} />
              <Text className="text-caption text-text">Verwalten</Text>
            </TouchableOpacity>
          </SectionHeader>
          <SupplementsCard
            supplements={supplements}
            logsToday={supplementLogs}
            onReload={load}
            onLocalToggle={setLocalSupplementToggle}
          />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function SectionHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <View className="mb-2 mt-1 flex-row items-center justify-between">
      <Text className="text-heading font-semibold text-text">{title}</Text>
      {children}
    </View>
  );
}
