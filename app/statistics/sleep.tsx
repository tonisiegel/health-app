import { useCallback, useState } from 'react';
import { View, Text, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { useFocusEffect, Stack } from 'expo-router';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { supabase } from '@/lib/supabase';
import type { SleepLog } from '@/lib/types';
import { colors } from '@/constants/colors';
import { isoDateBerlin, parseDbDate, todayBerlin } from '@/lib/date-utils';
import { BarChart, type BarDatum } from '@/components/statistics/BarChart';
import { RangePicker, type Range } from '@/components/statistics/RangePicker';

export default function SleepStatScreen() {
  const [range, setRange] = useState<Range>(7);
  const [rows, setRows] = useState<SleepLog[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const fromIso = rangeStartIso(range);
    let q = supabase.from('sleep_logs').select('*').order('sleep_date', { ascending: true });
    if (fromIso) q = q.gte('sleep_date', fromIso);
    const { data, error } = await q;
    if (error) Alert.alert('Fehler', error.message);
    setRows((data ?? []) as SleepLog[]);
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

  const data: BarDatum[] = buildDailyBars(rows, range, (r) => ({
    value: r.duration_min != null ? r.duration_min / 60 : null,
  }));

  const valid = rows.filter((r) => r.duration_min != null);
  const avg =
    valid.length > 0
      ? (valid.reduce((a, b) => a + (b.duration_min ?? 0), 0) / valid.length / 60).toFixed(1)
      : '–';
  const qualityAvg =
    valid.filter((r) => r.quality != null).length > 0
      ? (
          valid.filter((r) => r.quality != null).reduce((a, b) => a + (b.quality ?? 0), 0) /
          valid.filter((r) => r.quality != null).length
        ).toFixed(1)
      : '–';

  return (
    <View className="flex-1 bg-bg">
      <Stack.Screen
        options={{
          headerTitle: 'Schlaf-Verlauf',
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
            <Stat label="Ø Stunden" value={`${avg} h`} />
            <Stat label="Ø Qualität" value={`${qualityAvg}/5`} />
            <Stat label="Einträge" value={valid.length.toString()} />
          </View>

          <RangePicker value={range} onChange={setRange} />
          <View className="mt-4">
            <BarChart data={data} color={colors.sleep} height={220} unit="h" />
          </View>

          <Text className="mb-2 mt-6 text-small text-text-secondary">Einträge</Text>
          {rows
            .slice()
            .reverse()
            .map((r) => (
              <View
                key={r.id}
                className="mb-2 rounded-xl border-[0.5px] border-border bg-surface px-3 py-2"
              >
                <View className="flex-row items-center justify-between">
                  <Text className="text-small font-semibold text-text">
                    {format(parseDbDate(r.sleep_date), 'EEE d. MMM', { locale: de })}
                  </Text>
                  <Text className="text-small text-text">
                    {r.duration_min != null ? `${(r.duration_min / 60).toFixed(1)} h` : '–'}
                    {r.quality ? ` · ${r.quality}/5` : ''}
                  </Text>
                </View>
                {r.notes ? (
                  <Text className="mt-1 text-caption italic text-text-tertiary">{r.notes}</Text>
                ) : null}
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

function rangeStartIso(range: Range): string | null {
  if (range === 'all') return null;
  return isoDateBerlin(new Date(Date.now() - range * 86400_000));
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-1 rounded-xl border-[0.5px] border-border bg-surface px-3 py-2">
      <Text className="text-caption text-text-tertiary">{label}</Text>
      <Text className="mt-0.5 text-body font-semibold text-text">{value}</Text>
    </View>
  );
}

// Erzeugt Bar-Buckets für den gewählten Zeitraum aus chronologisch sortierten Rows.
function buildDailyBars<T extends { sleep_date?: string; logged_date?: string }>(
  rows: T[],
  range: Range,
  pick: (r: T) => { value: number | null },
): BarDatum[] {
  const days = range === 'all' ? rangeDaysFromRows(rows) : range;
  const todayMs = todayBerlin().getTime();
  const result: BarDatum[] = [];
  // Pro Tag den jüngsten Wert nehmen
  const byDay = new Map<string, T>();
  for (const r of rows) {
    const key = (r.sleep_date ?? r.logged_date) as string;
    if (key) byDay.set(key, r);
  }
  for (let offset = days - 1; offset >= 0; offset--) {
    const dayMs = todayMs - offset * 86400_000;
    const dayIso = isoDateBerlin(new Date(dayMs));
    const r = byDay.get(dayIso);
    const v = r ? pick(r).value : null;
    result.push({
      label: format(new Date(dayMs), days <= 14 ? 'EE' : 'd.M.', { locale: de }),
      value: v,
    });
  }
  return result;
}

function rangeDaysFromRows(rows: { sleep_date?: string; logged_date?: string }[]): number {
  if (rows.length === 0) return 7;
  const firstKey = rows[0].sleep_date ?? rows[0].logged_date;
  if (!firstKey) return 7;
  const days =
    Math.ceil((Date.now() - new Date(`${firstKey}T00:00:00Z`).getTime()) / 86400_000) + 1;
  return Math.max(7, Math.min(365, days));
}
