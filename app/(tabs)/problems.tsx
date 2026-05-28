import { useCallback, useMemo, useState } from 'react';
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
import { supabase } from '@/lib/supabase';
import type {
  Problem,
  Symptom,
  SymptomLogSession,
  SymptomLogValue,
  CheckInType,
} from '@/lib/types';
import { colors } from '@/constants/colors';
import { ProblemCard, type ProblemBundle } from '@/components/ProblemCard';
import { ProblemCheckInModal } from '@/components/ProblemCheckInModal';

export default function ProblemsScreen() {
  const router = useRouter();
  const [problems, setProblems] = useState<Problem[]>([]);
  const [symptoms, setSymptoms] = useState<Symptom[]>([]);
  const [sessions, setSessions] = useState<SymptomLogSession[]>([]);
  const [values, setValues] = useState<SymptomLogValue[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showSolved, setShowSolved] = useState(false);
  const [checkInTarget, setCheckInTarget] = useState<{ problem: Problem; type: CheckInType } | null>(null);

  const load = useCallback(async () => {
    // Sieben-Tage-Fenster reicht für die Trend-Anzeige; Detail-Screen lädt mehr selbst nach.
    const sevenDaysAgo = new Date(Date.now() - 7 * 86400_000).toISOString();
    const [
      { data: prob, error: e1 },
      { data: sym, error: e2 },
      { data: sess, error: e3 },
    ] = await Promise.all([
      supabase.from('problems').select('*').order('sort_order').order('name'),
      supabase.from('symptoms').select('*').eq('is_active', true).order('sort_order'),
      supabase
        .from('symptom_log_sessions')
        .select('*')
        .gte('logged_at', sevenDaysAgo)
        .order('logged_at', { ascending: false }),
    ]);
    if (e1) {
      Alert.alert('Fehler', e1.message);
      setProblems([]);
      return;
    }
    if (e2) console.warn(e2);
    if (e3) console.warn(e3);

    const sessionList = (sess ?? []) as SymptomLogSession[];
    setProblems((prob ?? []) as Problem[]);
    setSymptoms((sym ?? []) as Symptom[]);
    setSessions(sessionList);

    if (sessionList.length === 0) {
      setValues([]);
      return;
    }
    const sessionIds = sessionList.map((s) => s.id);
    const { data: vals, error: e4 } = await supabase
      .from('symptom_log_values')
      .select('*')
      .in('session_id', sessionIds);
    if (e4) {
      console.warn(e4);
      setValues([]);
    } else {
      setValues((vals ?? []) as SymptomLogValue[]);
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

  const { active, solved } = useMemo(() => {
    const act: Problem[] = [];
    const sol: Problem[] = [];
    for (const p of problems) {
      if (p.status === 'solved') sol.push(p);
      else act.push(p);
    }
    return { active: act, solved: sol };
  }, [problems]);

  function bundleFor(p: Problem): ProblemBundle {
    const probSymptoms = symptoms.filter((s) => s.problem_id === p.id);
    const probSessions = sessions.filter((s) => s.problem_id === p.id);
    const sessionIds = new Set(probSessions.map((s) => s.id));
    const probValues = values.filter((v) => sessionIds.has(v.session_id));
    return { problem: p, symptoms: probSymptoms, sessions: probSessions, values: probValues };
  }

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-bg">
      <View className="flex-row items-end justify-between px-5 pb-3 pt-2">
        <View>
          <Text className="text-small text-text-secondary">Gesundheit</Text>
          <Text className="mt-0.5 text-heading-lg font-semibold text-text">Aktuelle Probleme</Text>
        </View>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => router.push('/settings/problems')}
          className="h-9 w-9 items-center justify-center rounded-full border-[0.5px] border-border bg-surface"
          accessibilityLabel="Probleme verwalten / Neues Problem anlegen"
        >
          <Ionicons name="add" size={20} color={colors.text} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.text} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, paddingTop: 8 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.textSecondary}
              colors={[colors.text]}
            />
          }
        >
          {active.length === 0 ? (
            <View className="items-center px-6 py-12">
              <Ionicons name="leaf-outline" size={36} color={colors.textTertiary} />
              <Text className="mt-3 text-body text-text-secondary">Keine aktiven Probleme</Text>
              <Text className="mt-1 text-small text-text-tertiary">Genieß den Moment.</Text>
            </View>
          ) : (
            active.map((p) => (
              <ProblemCard
                key={p.id}
                bundle={bundleFor(p)}
                onCheckIn={() => setCheckInTarget({ problem: p, type: 'scheduled' })}
                onSpontaneous={() => setCheckInTarget({ problem: p, type: 'spontaneous' })}
              />
            ))
          )}

          {solved.length > 0 ? (
            <View className="mt-4">
              <TouchableOpacity
                onPress={() => setShowSolved((v) => !v)}
                activeOpacity={0.7}
                className="flex-row items-center justify-between rounded-xl border-[0.5px] border-border bg-surface px-4 py-3"
              >
                <Text className="text-small text-text-secondary">
                  Gelöst ({solved.length})
                </Text>
                <Ionicons
                  name={showSolved ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={colors.textTertiary}
                />
              </TouchableOpacity>
              {showSolved ? (
                <View className="mt-2 gap-2">
                  {solved.map((p) => (
                    <TouchableOpacity
                      key={p.id}
                      activeOpacity={0.7}
                      onPress={() => router.push({ pathname: '/problem/[id]', params: { id: p.id } })}
                      className="rounded-xl border-[0.5px] border-border bg-surface px-4 py-3"
                    >
                      <Text className="text-body text-text">{p.name}</Text>
                      {p.solved_at ? (
                        <Text className="text-caption text-text-tertiary">
                          gelöst {new Date(p.solved_at).toLocaleDateString('de-DE')}
                        </Text>
                      ) : null}
                    </TouchableOpacity>
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
      )}

      <ProblemCheckInModal
        visible={!!checkInTarget}
        problem={checkInTarget?.problem ?? null}
        checkInType={checkInTarget?.type ?? 'scheduled'}
        onClose={() => setCheckInTarget(null)}
        onSaved={() => {
          setCheckInTarget(null);
          load();
        }}
      />
    </SafeAreaView>
  );
}
