import { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useFocusEffect, useRouter, Stack } from 'expo-router';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { supabase } from '@/lib/supabase';
import type {
  Problem,
  Symptom,
  SymptomLogSession,
  SymptomLogValue,
  CheckInType,
} from '@/lib/types';
import { colors } from '@/constants/colors';
import { SymptomMiniTrend, type TrendPoint } from '@/components/SymptomMiniTrend';
import { ProblemCheckInModal } from '@/components/ProblemCheckInModal';

type Range = 7 | 30 | 90 | 'all';

export default function ProblemDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [problem, setProblem] = useState<Problem | null>(null);
  const [symptoms, setSymptoms] = useState<Symptom[]>([]);
  const [sessions, setSessions] = useState<SymptomLogSession[]>([]);
  const [values, setValues] = useState<SymptomLogValue[]>([]);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<Range>(7);
  const [checkInTarget, setCheckInTarget] = useState<CheckInType | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    const [{ data: p, error: e1 }, { data: sym, error: e2 }] = await Promise.all([
      supabase.from('problems').select('*').eq('id', id).single(),
      supabase
        .from('symptoms')
        .select('*')
        .eq('problem_id', id)
        .order('sort_order'),
    ]);
    if (e1) {
      Alert.alert('Fehler', e1.message);
      return;
    }
    setProblem(p as Problem);
    setSymptoms((sym ?? []) as Symptom[]);
    if (e2) console.warn(e2);

    const fromIso = rangeStart(range);
    let q = supabase
      .from('symptom_log_sessions')
      .select('*')
      .eq('problem_id', id)
      .order('logged_at', { ascending: false });
    if (fromIso) q = q.gte('logged_at', fromIso);
    const { data: sess, error: e3 } = await q;
    if (e3) {
      console.warn(e3);
      setSessions([]);
      setValues([]);
      return;
    }
    const sessionList = (sess ?? []) as SymptomLogSession[];
    setSessions(sessionList);
    if (sessionList.length === 0) {
      setValues([]);
      return;
    }
    const { data: vals, error: e4 } = await supabase
      .from('symptom_log_values')
      .select('*')
      .in('session_id', sessionList.map((s) => s.id));
    if (e4) {
      console.warn(e4);
      setValues([]);
    } else {
      setValues((vals ?? []) as SymptomLogValue[]);
    }
  }, [id, range]);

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

  async function toggleStatus() {
    if (!problem) return;
    const targetSolved = problem.status === 'active';
    const confirm = await new Promise<boolean>((resolve) => {
      Alert.alert(
        targetSolved ? 'Problem lösen?' : 'Problem wieder aktivieren?',
        targetSolved
          ? 'Es wird aus der Hauptliste entfernt und unter „Gelöst" einsortiert.'
          : 'Es taucht wieder in der aktiven Liste auf.',
        [
          { text: 'Abbrechen', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Ja', onPress: () => resolve(true) },
        ],
      );
    });
    if (!confirm) return;
    setActionBusy(true);
    const payload = targetSolved
      ? { status: 'solved' as const, solved_at: new Date().toISOString() }
      : { status: 'active' as const, solved_at: null, reactivated_at: new Date().toISOString() };
    const { error } = await supabase.from('problems').update(payload).eq('id', problem.id);
    setActionBusy(false);
    if (error) {
      Alert.alert('Fehler', error.message);
      return;
    }
    if (targetSolved) router.back();
    else load();
  }

  const buildTrend = useMemo(() => buildTrendFactory(sessions, values, range), [sessions, values, range]);

  if (loading || !problem) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-bg">
        <ActivityIndicator color={colors.text} />
      </SafeAreaView>
    );
  }

  return (
    <View className="flex-1 bg-bg">
      <Stack.Screen
        options={{
          headerBackTitle: '',
          headerTitle: '',
          headerStyle: { backgroundColor: colors.bg },
          headerShadowVisible: false,
          headerTintColor: colors.text,
        }}
      />

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 140 }}>
        <Text className="text-heading-lg font-semibold text-text">{problem.name}</Text>
        {problem.description ? (
          <Text className="mt-1 text-small text-text-secondary">{problem.description}</Text>
        ) : null}
        <View className="mt-2 flex-row items-center gap-2">
          <View
            className={`rounded-full px-2.5 py-0.5 ${problem.status === 'solved' ? 'bg-success/20' : 'bg-warning/20'}`}
          >
            <Text
              className={`text-caption font-semibold ${problem.status === 'solved' ? 'text-success' : 'text-warning'}`}
            >
              {problem.status === 'solved' ? 'gelöst' : 'aktiv'}
            </Text>
          </View>
          {problem.check_in_time ? (
            <Text className="text-caption text-text-tertiary">
              Check-in: {problem.check_in_time.slice(0, 5)}
            </Text>
          ) : null}
        </View>

        <View className="mt-5 flex-row gap-2">
          {(['7', '30', '90', 'all'] as const).map((r) => {
            const v: Range = r === 'all' ? 'all' : (Number(r) as 7 | 30 | 90);
            const active = range === v;
            return (
              <TouchableOpacity
                key={r}
                onPress={() => setRange(v)}
                activeOpacity={0.7}
                className={`flex-1 items-center rounded-xl border-[0.5px] px-3 py-2 ${active ? 'border-success bg-success/10' : 'border-border bg-surface'}`}
              >
                <Text className={`text-small ${active ? 'text-success' : 'text-text'}`}>
                  {r === 'all' ? 'Alles' : `${r}T`}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View className="mt-5 gap-3">
          {symptoms.map((s) => {
            const points = buildTrend(s);
            const latest = latestValue(values, sessions, s.id);
            return (
              <View key={s.id} className="rounded-2xl border-[0.5px] border-border bg-surface p-4">
                <View className="flex-row items-start justify-between">
                  <View className="flex-1 pr-3">
                    <Text className="text-body text-text">{s.name}</Text>
                    <Text className="text-caption text-text-tertiary">
                      {s.input_type === 'scale_0_10' ? `Skala ${s.scale_min}–${s.scale_max}` : 'Ja/Nein'}
                    </Text>
                  </View>
                  <Text className="text-heading font-semibold text-text">
                    {formatLatest(s, latest)}
                  </Text>
                </View>
                {points.length > 0 ? (
                  <View className="mt-3">
                    <SymptomMiniTrend symptom={s} points={points} maxHeight={36} />
                  </View>
                ) : (
                  <Text className="mt-2 text-caption text-text-tertiary">
                    keine Werte in diesem Zeitraum
                  </Text>
                )}
              </View>
            );
          })}
        </View>

        <View className="mt-6">
          <Text className="mb-2 text-small text-text-secondary">History</Text>
          {sessions.length === 0 ? (
            <Text className="rounded-xl border-[0.5px] border-border bg-surface px-4 py-3 text-small text-text-tertiary">
              Noch keine Einträge in diesem Zeitraum.
            </Text>
          ) : (
            sessions.map((sess) => (
              <HistoryRow
                key={sess.id}
                session={sess}
                symptoms={symptoms}
                values={values.filter((v) => v.session_id === sess.id)}
              />
            ))
          )}
        </View>
      </ScrollView>

      <SafeAreaView edges={['bottom']} className="absolute inset-x-0 bottom-0 bg-bg">
        <View className="flex-row gap-2 border-t-[0.5px] border-border px-5 py-3">
          {problem.status === 'active' ? (
            <>
              <TouchableOpacity
                onPress={() => setCheckInTarget('scheduled')}
                activeOpacity={0.7}
                className="flex-1 items-center rounded-2xl border-[0.5px] border-border bg-surface px-3 py-3"
              >
                <Text className="text-small text-text">Check-in</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setCheckInTarget('spontaneous')}
                activeOpacity={0.7}
                className="flex-1 items-center rounded-2xl border-[0.5px] border-border bg-surface px-3 py-3"
              >
                <Text className="text-small text-text">Spontan loggen</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={toggleStatus}
                disabled={actionBusy}
                activeOpacity={0.7}
                className="flex-1 items-center rounded-2xl bg-success px-3 py-3"
              >
                {actionBusy ? (
                  <ActivityIndicator color={colors.bg} />
                ) : (
                  <Text className="text-small font-semibold text-bg">Lösen</Text>
                )}
              </TouchableOpacity>
            </>
          ) : (
            <TouchableOpacity
              onPress={toggleStatus}
              disabled={actionBusy}
              activeOpacity={0.7}
              className="flex-1 items-center rounded-2xl border-[0.5px] border-border bg-surface px-3 py-3"
            >
              {actionBusy ? (
                <ActivityIndicator color={colors.text} />
              ) : (
                <Text className="text-body text-text">Reaktivieren</Text>
              )}
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={() => router.push({ pathname: '/settings/problems', params: { focus: problem.id } })}
            activeOpacity={0.7}
            className="items-center justify-center rounded-2xl border-[0.5px] border-border bg-surface px-3 py-3"
            accessibilityLabel="Problem bearbeiten"
          >
            <Ionicons name="settings-outline" size={18} color={colors.text} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      <ProblemCheckInModal
        visible={!!checkInTarget}
        problem={problem}
        checkInType={checkInTarget ?? 'scheduled'}
        onClose={() => setCheckInTarget(null)}
        onSaved={() => {
          setCheckInTarget(null);
          load();
        }}
      />
    </View>
  );
}

function rangeStart(range: Range): string | null {
  if (range === 'all') return null;
  return new Date(Date.now() - range * 86400_000).toISOString();
}

function latestValue(
  values: SymptomLogValue[],
  sessions: SymptomLogSession[],
  symptomId: string,
): SymptomLogValue | null {
  for (const sess of sessions) {
    const v = values.find((vv) => vv.session_id === sess.id && vv.symptom_id === symptomId);
    if (v) return v;
  }
  return null;
}

function formatLatest(
  symptom: Pick<Symptom, 'input_type' | 'scale_max'>,
  v: SymptomLogValue | null,
): string {
  if (!v) return '–';
  if (symptom.input_type === 'scale_0_10') {
    return v.value_numeric != null ? `${v.value_numeric} / ${symptom.scale_max ?? 10}` : '–';
  }
  if (v.value_bool == null) return '–';
  return v.value_bool ? 'ja' : 'nein';
}

// Erzeugt eine Trend-Funktion für den gewählten Range. Anzahl Bars ist begrenzt,
// damit die Sparkline lesbar bleibt — bei langen Ranges wird in Buckets aggregiert.
function buildTrendFactory(
  sessions: SymptomLogSession[],
  values: SymptomLogValue[],
  range: Range,
): (symptom: Symptom) => TrendPoint[] {
  const buckets = range === 7 ? 7 : range === 30 ? 30 : range === 90 ? 30 : 30;
  const days = range === 'all' ? maxRangeDays(sessions) : range;
  const periodStart = Date.now() - days * 86400_000;
  const bucketSizeMs = (days * 86400_000) / buckets;

  return (symptom: Symptom) => {
    const points: TrendPoint[] = Array.from({ length: buckets }, () => ({}));
    // Älteste sessions zuerst durchgehen, ein Wert pro Bucket (jüngster gewinnt).
    const sorted = [...sessions].sort((a, b) => a.logged_at.localeCompare(b.logged_at));
    for (const sess of sorted) {
      const t = new Date(sess.logged_at).getTime();
      if (t < periodStart) continue;
      const bucketIdx = Math.min(buckets - 1, Math.floor((t - periodStart) / bucketSizeMs));
      const v = values.find((vv) => vv.session_id === sess.id && vv.symptom_id === symptom.id);
      if (!v) continue;
      points[bucketIdx] = { value_numeric: v.value_numeric, value_bool: v.value_bool };
    }
    return points;
  };
}

function maxRangeDays(sessions: SymptomLogSession[]): number {
  if (sessions.length === 0) return 7;
  const oldest = sessions[sessions.length - 1];
  const days = Math.ceil((Date.now() - new Date(oldest.logged_at).getTime()) / 86400_000);
  return Math.max(7, days);
}

function HistoryRow({
  session,
  symptoms,
  values,
}: {
  session: SymptomLogSession;
  symptoms: Symptom[];
  values: SymptomLogValue[];
}) {
  const d = new Date(session.logged_at);
  return (
    <View className="mb-2 rounded-xl border-[0.5px] border-border bg-surface px-4 py-3">
      <View className="flex-row items-center justify-between">
        <Text className="text-small font-semibold text-text">
          {format(d, 'd. MMM yyyy · HH:mm', { locale: de })}
        </Text>
        <Text className="text-caption text-text-tertiary">
          {session.check_in_type === 'scheduled' ? 'Check-in' : 'spontan'}
        </Text>
      </View>
      <View className="mt-2 gap-1">
        {values.map((v) => {
          const sym = symptoms.find((s) => s.id === v.symptom_id);
          if (!sym) return null;
          const label =
            sym.input_type === 'scale_0_10'
              ? `${v.value_numeric ?? '–'} / ${sym.scale_max ?? 10}`
              : v.value_bool === true
                ? 'ja'
                : v.value_bool === false
                  ? 'nein'
                  : '–';
          return (
            <View key={v.id} className="flex-row justify-between">
              <Text className="text-caption text-text-secondary">{sym.name}</Text>
              <Text className="text-caption text-text">{label}</Text>
            </View>
          );
        })}
      </View>
      {session.comment ? (
        <Text className="mt-2 text-caption italic text-text-tertiary">{session.comment}</Text>
      ) : null}
    </View>
  );
}
