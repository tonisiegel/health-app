import { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  TextInput,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useFocusEffect, useRouter, Stack } from 'expo-router';
import { supabase } from '@/lib/supabase';
import type {
  AppEvent,
  Workout,
  ExternalActivityType,
  WorkoutExerciseWithExercise,
  EventExerciseLog,
} from '@/lib/types';
import { eventAccentColor, colors } from '@/constants/colors';
import { formatTime, formatDuration, parseDbDate, formatHeader } from '@/lib/date-utils';
import { ExerciseItem } from '@/components/ExerciseItem';
import { EventQuickMenu } from '@/components/EventQuickMenu';

type LoadedEvent = AppEvent & {
  workout: Pick<Workout, 'name' | 'category' | 'location' | 'estimated_duration_min'> | null;
  external_activity: Pick<ExternalActivityType, 'name' | 'color' | 'default_location' | 'default_duration_min'> | null;
};

export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [event, setEvent] = useState<LoadedEvent | null>(null);
  const [items, setItems] = useState<WorkoutExerciseWithExercise[]>([]);
  const [logs, setLogs] = useState<EventExerciseLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [finishing, setFinishing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Lokale Bearbeitungsfelder für externe Aktivitäten
  const [extDuration, setExtDuration] = useState('');
  const [extNotes, setExtNotes] = useState('');

  const load = useCallback(async () => {
    if (!id) return;
    const [{ data: ev, error: e1 }, { data: l, error: e3 }] = await Promise.all([
      supabase
        .from('events')
        .select(
          '*, workout:workouts(name, category, location, estimated_duration_min), external_activity:external_activity_types(name, color, default_location, default_duration_min)',
        )
        .eq('id', id)
        .single(),
      supabase.from('event_exercise_logs').select('*').eq('event_id', id),
    ]);
    if (e1) {
      Alert.alert('Fehler', e1.message);
      return;
    }
    const loaded = ev as LoadedEvent;
    setEvent(loaded);
    setLogs((l ?? []) as EventExerciseLog[]);
    if (e3) console.warn(e3);

    if (loaded.event_type === 'external_activity') {
      setExtDuration(
        loaded.duration_min?.toString() ??
          loaded.external_activity?.default_duration_min?.toString() ??
          '',
      );
      setExtNotes(loaded.notes ?? '');
    }

    if (loaded.workout_id) {
      const { data: we, error: e2 } = await supabase
        .from('workout_exercises')
        .select('*, exercise:exercises(*)')
        .eq('workout_id', loaded.workout_id)
        .order('sort_order', { ascending: true });
      if (e2) {
        Alert.alert('Fehler', e2.message);
        setItems([]);
      } else {
        setItems((we ?? []) as WorkoutExerciseWithExercise[]);
      }
    } else {
      setItems([]);
    }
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

  const mainItems = useMemo(() => items.filter((i) => !i.is_alternative), [items]);
  const alternativesByParent = useMemo(() => {
    const map = new Map<string, WorkoutExerciseWithExercise[]>();
    for (const i of items) {
      if (i.is_alternative && i.alternative_for) {
        const arr = map.get(i.alternative_for) ?? [];
        arr.push(i);
        map.set(i.alternative_for, arr);
      }
    }
    return map;
  }, [items]);

  const totalTargetSets = useMemo(
    () => mainItems.reduce((sum, i) => sum + (i.sets ?? (i.duration_sec ? 1 : 0)), 0),
    [mainItems],
  );
  const doneSets = useMemo(() => {
    const ids = new Set(mainItems.map((i) => i.exercise_id));
    return logs.filter((l) => ids.has(l.exercise_id) && !l.is_skipped).length;
  }, [logs, mainItems]);

  async function finish() {
    if (!event) return;

    const payload: Record<string, unknown> = {
      status: 'completed',
      completed_at: new Date().toISOString(),
    };
    if (event.event_type === 'external_activity') {
      const parsed = extDuration ? Number(extDuration) : null;
      payload.duration_min = parsed && !Number.isNaN(parsed) ? Math.round(parsed) : null;
      payload.notes = extNotes.trim() || null;
    }

    const finishNow = async () => {
      setFinishing(true);
      const { error } = await supabase.from('events').update(payload).eq('id', event.id);
      setFinishing(false);
      if (error) {
        Alert.alert('Fehler', error.message);
        return;
      }
      router.back();
    };

    if (event.event_type === 'workout' && totalTargetSets > 0 && doneSets < totalTargetSets) {
      Alert.alert(
        'Trotzdem abschließen?',
        `Erst ${doneSets} von ${totalTargetSets} Sätzen erledigt.`,
        [
          { text: 'Abbrechen', style: 'cancel' },
          { text: 'Abschließen', style: 'destructive', onPress: finishNow },
        ],
      );
    } else {
      finishNow();
    }
  }

  if (loading || !event) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-bg">
        <ActivityIndicator color={colors.text} />
      </SafeAreaView>
    );
  }

  const isWorkout = event.event_type === 'workout';
  const name = event.workout?.name ?? event.external_activity?.name ?? '—';
  const location = event.workout?.location ?? event.external_activity?.default_location ?? null;
  const duration =
    event.workout?.estimated_duration_min ?? event.external_activity?.default_duration_min ?? null;
  const accent = eventAccentColor(event.workout?.category, event.external_activity?.color);
  const dateObj = parseDbDate(event.scheduled_date);
  const header = formatHeader(dateObj);
  const completed = event.status === 'completed';
  const skipped = event.status === 'skipped';
  const finished = completed || skipped;
  const buttonLabel = isWorkout ? 'Session abschließen' : 'Aktivität abschließen';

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

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 120 }}>
        <TouchableOpacity
          activeOpacity={0.9}
          onLongPress={() => setMenuOpen(true)}
          delayLongPress={350}
          className="mb-4 rounded-2xl border-[0.5px] border-border p-4"
          style={{ borderLeftColor: accent, borderLeftWidth: 3 }}
        >
          <Text className="text-small text-text-secondary">{location ?? ' '}</Text>
          <Text className="mt-0.5 text-heading-lg font-semibold text-text">{name}</Text>
          <Text className="mt-1 text-small text-text-secondary">
            {`${header.weekday} · ${header.full}`}
            {event.scheduled_time ? ` · ${formatTime(event.scheduled_time)}` : ''}
            {duration ? ` · ${formatDuration(duration)}` : ''}
          </Text>
          {isWorkout && totalTargetSets > 0 ? (
            <Text className="mt-2 text-caption text-text-tertiary">
              {doneSets} / {totalTargetSets} Sätze erledigt
            </Text>
          ) : null}
          {skipped ? (
            <Text className="mt-2 text-caption text-text-tertiary">Ausgelassen</Text>
          ) : null}
        </TouchableOpacity>

        {isWorkout ? (
          <>
            {mainItems.map((it) => (
              <ExerciseItem
                key={it.id}
                eventId={event.id}
                item={it}
                alternatives={alternativesByParent.get(it.id) ?? []}
                logs={logs}
                onChange={load}
              />
            ))}
            {mainItems.length === 0 ? (
              <Text className="px-2 py-8 text-center text-body text-text-tertiary">
                Keine Übungen hinterlegt.
              </Text>
            ) : null}
          </>
        ) : (
          <View className="rounded-2xl border-[0.5px] border-border bg-surface p-4">
            <Text className="mb-1 text-small text-text-secondary">Dauer (Minuten)</Text>
            <TextInput
              value={extDuration}
              onChangeText={setExtDuration}
              keyboardType="numeric"
              editable={!finished}
              placeholder={event.external_activity?.default_duration_min?.toString() ?? 'z.B. 90'}
              placeholderTextColor={colors.textTertiary}
              className="mb-4 rounded-xl border-[0.5px] border-border bg-surface-elevated px-3 py-2 text-body text-text"
            />
            <Text className="mb-1 text-small text-text-secondary">Notiz</Text>
            <TextInput
              value={extNotes}
              onChangeText={setExtNotes}
              multiline
              editable={!finished}
              placeholder="Wie lief's? Intensität, Beobachtungen…"
              placeholderTextColor={colors.textTertiary}
              className="min-h-[80px] rounded-xl border-[0.5px] border-border bg-surface-elevated px-3 py-2 text-body text-text"
            />
          </View>
        )}
      </ScrollView>

      <SafeAreaView edges={['bottom']} className="absolute inset-x-0 bottom-0 bg-bg">
        <View className="border-t-[0.5px] border-border px-5 py-3">
          <TouchableOpacity
            onPress={finish}
            disabled={finishing || finished}
            activeOpacity={0.8}
            className={`items-center rounded-2xl px-4 py-4 ${finished ? 'bg-surface' : 'bg-success'}`}
          >
            {finishing ? (
              <ActivityIndicator color={colors.bg} />
            ) : completed ? (
              <View className="flex-row items-center gap-2">
                <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                <Text className="text-body font-semibold text-success">Abgeschlossen</Text>
              </View>
            ) : skipped ? (
              <Text className="text-body font-semibold text-text-tertiary">Ausgelassen</Text>
            ) : (
              <Text className="text-body font-semibold text-bg">{buttonLabel}</Text>
            )}
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      <EventQuickMenu
        visible={menuOpen}
        event={event}
        onClose={() => setMenuOpen(false)}
        onDone={() => {
          setMenuOpen(false);
          router.back();
        }}
      />
    </View>
  );
}
