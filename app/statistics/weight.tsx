import { useCallback, useState } from 'react';
import { View, Text, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { useFocusEffect, Stack } from 'expo-router';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { supabase } from '@/lib/supabase';
import type { WeightLog } from '@/lib/types';
import { colors } from '@/constants/colors';
import { isoDateBerlin, parseDbDate, todayBerlin } from '@/lib/date-utils';
import { BarChart, type BarDatum } from '@/components/statistics/BarChart';
import { RangePicker, type Range } from '@/components/statistics/RangePicker';

export default function WeightStatScreen() {
  const [range, setRange] = useState<Range>(30);
  const [rows, setRows] = useState<WeightLog[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const fromIso = range === 'all' ? null : isoDateBerlin(new Date(Date.now() - range * 86400_000));
    let q = supabase.from('weight_logs').select('*').order('logged_date', { ascending: true });
    if (fromIso) q = q.gte('logged_date', fromIso);
    const { data, error } = await q;
    if (error) Alert.alert('Fehler', error.message);
    setRows((data ?? []) as WeightLog[]);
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

  // Pro Tag den letzten Eintrag (egal welche Tageszeit)
  const days = range === 'all' ? Math.max(7, rangeDaysFromRows(rows)) : range;
  const byDay = new Map<string, WeightLog>();
  for (const r of rows) byDay.set(r.logged_date, r);
  const todayMs = todayBerlin().getTime();
  const dayBars: BarDatum[] = [];
  for (let off = days - 1; off >= 0; off--) {
    const dayMs = todayMs - off * 86400_000;
    const dayIso = isoDateBerlin(new Date(dayMs));
    const r = byDay.get(dayIso);
    dayBars.push({
      label: format(new Date(dayMs), days <= 14 ? 'EE' : 'd.M.', { locale: de }),
      value: r ? Number(r.weight_kg) : null,
    });
  }

  const nums = dayBars.map((b) => b.value).filter((v): v is number => v != null);
  const minW = nums.length ? Math.min(...nums) : 0;
  const maxW = nums.length ? Math.max(...nums) : 0;
  const latest = rows.length ? Number(rows[rows.length - 1].weight_kg) : null;
  const first = rows.length ? Number(rows[0].weight_kg) : null;
  const delta = latest != null && first != null ? latest - first : null;

  return (
    <View className="flex-1 bg-bg">
      <Stack.Screen
        options={{
          headerTitle: 'Gewicht-Verlauf',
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
            <Stat label="Aktuell" value={latest != null ? `${latest.toFixed(1)} kg` : '–'} />
            <Stat
              label="Δ Zeitraum"
              value={
                delta != null
                  ? `${delta >= 0 ? '+' : ''}${delta.toFixed(1)} kg`
                  : '–'
              }
            />
            <Stat
              label="Spanne"
              value={nums.length ? `${minW.toFixed(1)} – ${maxW.toFixed(1)}` : '–'}
            />
          </View>

          <RangePicker value={range} onChange={setRange} />
          <View className="mt-4">
            <BarChart
              data={dayBars}
              color={colors.weight}
              height={220}
              yMin={nums.length ? Math.floor(minW - 1) : 0}
              yMax={nums.length ? Math.ceil(maxW + 1) : 100}
              unit=" kg"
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
                <View>
                  <Text className="text-small font-semibold text-text">
                    {format(parseDbDate(r.logged_date), 'EEE d. MMM', { locale: de })}
                  </Text>
                  {r.time_of_day ? (
                    <Text className="text-caption text-text-tertiary">
                      {r.time_of_day === 'morning' ? 'morgens' : 'abends'}
                    </Text>
                  ) : null}
                </View>
                <Text className="text-body text-text">{Number(r.weight_kg).toFixed(1)} kg</Text>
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

function rangeDaysFromRows(rows: WeightLog[]): number {
  if (rows.length === 0) return 7;
  const first = rows[0].logged_date;
  return Math.ceil((Date.now() - new Date(`${first}T00:00:00Z`).getTime()) / 86400_000) + 1;
}
