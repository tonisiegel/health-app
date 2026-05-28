import { useCallback, useState } from 'react';
import { View, Text, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { useFocusEffect, Stack } from 'expo-router';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { supabase } from '@/lib/supabase';
import type { WaterLog, UserSettings } from '@/lib/types';
import { colors } from '@/constants/colors';
import { isoDateBerlin, parseDbDate, todayBerlin } from '@/lib/date-utils';
import { BarChart, type BarDatum } from '@/components/statistics/BarChart';
import { RangePicker, type Range } from '@/components/statistics/RangePicker';

export default function WaterStatScreen() {
  const [range, setRange] = useState<Range>(7);
  const [rows, setRows] = useState<WaterLog[]>([]);
  const [goal, setGoal] = useState(2500);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const fromIso = range === 'all' ? null : isoDateBerlin(new Date(Date.now() - range * 86400_000));
    let q = supabase.from('water_logs').select('*').order('logged_date', { ascending: true });
    if (fromIso) q = q.gte('logged_date', fromIso);
    const [{ data, error }, { data: us }] = await Promise.all([
      q,
      supabase.from('user_settings').select('*').eq('id', 1).maybeSingle(),
    ]);
    if (error) Alert.alert('Fehler', error.message);
    setRows((data ?? []) as WaterLog[]);
    setGoal((us as UserSettings | null)?.water_goal_ml ?? 2500);
  }, [range]);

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

  const days = range === 'all' ? Math.max(7, rangeDaysFromRows(rows)) : range;
  const byDay = new Map<string, WaterLog>();
  for (const r of rows) byDay.set(r.logged_date, r);
  const todayMs = todayBerlin().getTime();
  const dayBars: BarDatum[] = [];
  for (let off = days - 1; off >= 0; off--) {
    const dayMs = todayMs - off * 86400_000;
    const dayIso = isoDateBerlin(new Date(dayMs));
    const r = byDay.get(dayIso);
    dayBars.push({
      label: format(new Date(dayMs), days <= 14 ? 'EE' : 'd.M.', { locale: de }),
      value: r ? r.amount_ml : null,
    });
  }

  const valid = rows.filter((r) => r.amount_ml != null);
  const avgMl =
    valid.length > 0 ? Math.round(valid.reduce((a, b) => a + b.amount_ml, 0) / valid.length) : 0;
  const goalHits = valid.filter((r) => r.amount_ml >= goal).length;

  return (
    <View className="flex-1 bg-bg">
      <Stack.Screen
        options={{
          headerTitle: 'Wasser-Verlauf',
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
          <View className="mb-4 flex-row gap-3">
            <Stat label="Ø Tagesmenge" value={`${avgMl} ml`} />
            <Stat label="Ziel" value={`${goal} ml`} />
            <Stat label="Tage am Ziel" value={`${goalHits} / ${valid.length}`} />
          </View>

          <RangePicker value={range} onChange={setRange} />
          <View className="mt-4">
            <BarChart
              data={dayBars}
              color={colors.water}
              height={220}
              yMax={Math.max(goal * 1.2, ...dayBars.map((b) => b.value ?? 0))}
              yTicks={[0, goal / 2, goal, goal * 1.5]}
              unit=" ml"
            />
          </View>

          <Text className="mb-2 mt-6 text-small text-text-secondary">Einträge</Text>
          {rows
            .slice()
            .reverse()
            .map((r) => (
              <View
                key={r.id}
                className="mb-2 flex-row items-center justify-between rounded-xl border-[0.5px] border-border bg-surface px-3 py-2"
              >
                <Text className="text-small font-semibold text-text">
                  {format(parseDbDate(r.logged_date), 'EEE d. MMM', { locale: de })}
                </Text>
                <Text className="text-body text-text">
                  {r.amount_ml} ml
                  {r.amount_ml >= goal ? ' ✓' : ''}
                </Text>
              </View>
            ))}
          {rows.length === 0 ? (
            <Text className="text-center text-small text-text-tertiary">
              Keine Einträge im gewählten Zeitraum.
            </Text>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-1 rounded-xl border-[0.5px] border-border bg-surface px-3 py-2">
      <Text className="text-caption text-text-tertiary">{label}</Text>
      <Text className="mt-0.5 text-body font-semibold text-text">{value}</Text>
    </View>
  );
}

function rangeDaysFromRows(rows: WaterLog[]): number {
  if (rows.length === 0) return 7;
  const first = rows[0].logged_date;
  return Math.ceil((Date.now() - new Date(`${first}T00:00:00Z`).getTime()) / 86400_000) + 1;
}
