import { View, Text, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import type { Problem, Symptom, SymptomLogValue, SymptomLogSession } from '@/lib/types';
import { colors } from '@/constants/colors';
import { isoDateBerlin, todayBerlin } from '@/lib/date-utils';
import { SymptomMiniTrend, type TrendPoint } from './SymptomMiniTrend';

export interface ProblemBundle {
  problem: Problem;
  symptoms: Symptom[];
  // Sessions absteigend (jüngste zuerst), gefiltert auf relevante Zeitspanne
  sessions: SymptomLogSession[];
  values: SymptomLogValue[];
}

interface Props {
  bundle: ProblemBundle;
  onCheckIn: () => void;
  onSpontaneous: () => void;
}

export function ProblemCard({ bundle, onCheckIn, onSpontaneous }: Props) {
  const router = useRouter();
  const { problem, symptoms, sessions, values } = bundle;
  const latestSession = sessions[0];

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => router.push({ pathname: '/problem/[id]', params: { id: problem.id } })}
      className="mb-3 rounded-2xl border-[0.5px] border-border bg-surface p-4"
    >
      <View className="flex-row items-start justify-between">
        <View className="flex-1 pr-3">
          <Text className="text-heading font-semibold text-text">{problem.name}</Text>
          {problem.description ? (
            <Text className="mt-0.5 text-caption text-text-tertiary" numberOfLines={2}>
              {problem.description}
            </Text>
          ) : null}
        </View>
        <Text className="text-caption text-text-tertiary">
          {latestSession ? formatLastCheckin(latestSession.logged_at) : 'kein Check-in'}
        </Text>
      </View>

      <View className="mt-3 gap-2">
        {symptoms.map((s) => {
          const latest = findLatestValue(values, sessions, s.id);
          const trendPoints = buildTrendPoints(values, sessions, s.id);
          return (
            <View key={s.id} className="flex-row items-center gap-3">
              <View className="flex-1">
                <Text className="text-small text-text">{s.name}</Text>
                <View className="mt-1">
                  <SymptomMiniTrend symptom={s} points={trendPoints} />
                </View>
              </View>
              <View className="w-16 items-end">
                <Text className="text-body font-semibold text-text">{formatLatest(s, latest)}</Text>
              </View>
            </View>
          );
        })}
      </View>

      <View className="mt-4 flex-row gap-2">
        <TouchableOpacity
          onPress={onCheckIn}
          activeOpacity={0.7}
          className="flex-1 items-center rounded-xl border-[0.5px] border-border bg-surface-elevated px-3 py-2"
        >
          <Text className="text-small text-text">Check-in jetzt</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={onSpontaneous}
          activeOpacity={0.7}
          className="flex-1 items-center rounded-xl border-[0.5px] border-border bg-surface-elevated px-3 py-2"
        >
          <Text className="text-small text-text">Spontan loggen</Text>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
}

function findLatestValue(
  values: SymptomLogValue[],
  sessions: SymptomLogSession[],
  symptomId: string,
): SymptomLogValue | null {
  // sessions ist absteigend sortiert
  for (const sess of sessions) {
    const v = values.find((vv) => vv.session_id === sess.id && vv.symptom_id === symptomId);
    if (v) return v;
  }
  return null;
}

function buildTrendPoints(
  values: SymptomLogValue[],
  sessions: SymptomLogSession[],
  symptomId: string,
): TrendPoint[] {
  // Nimm die letzten 7 Tage (ein Punkt pro Tag, jüngster Wert des Tages).
  // Älteste links, jüngste rechts.
  const todayIso = isoDateBerlin(todayBerlin());
  const todayMs = new Date(`${todayIso}T00:00:00Z`).getTime();
  const days: TrendPoint[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const dayMs = todayMs - offset * 86400_000;
    const dayIso = new Date(dayMs).toISOString().slice(0, 10);
    // Sessions an diesem Tag (UTC-Vergleich reicht für Annäherung)
    const sessionsThatDay = sessions.filter((s) => s.logged_at.slice(0, 10) === dayIso);
    let point: TrendPoint = {};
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

function formatLatest(symptom: Pick<Symptom, 'input_type' | 'scale_max'>, v: SymptomLogValue | null): string {
  if (!v) return '–';
  if (symptom.input_type === 'scale_0_10') {
    if (v.value_numeric == null) return '–';
    return `${v.value_numeric} / ${symptom.scale_max ?? 10}`;
  }
  if (v.value_bool == null) return '–';
  return v.value_bool ? 'ja' : 'nein';
}

function formatLastCheckin(loggedAt: string): string {
  const d = new Date(loggedAt);
  const todayIso = isoDateBerlin(todayBerlin());
  const sameDay = loggedAt.slice(0, 10) === todayIso;
  if (sameDay) return `heute ${format(d, 'HH:mm', { locale: de })}`;
  return format(d, 'd. MMM HH:mm', { locale: de });
}
