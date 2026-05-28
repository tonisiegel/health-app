import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, Stack } from 'expo-router';
import { supabase } from '@/lib/supabase';
import type { Workout, WorkoutCategory, Exercise, WorkoutExercise } from '@/lib/types';
import { colors, workoutCategoryColor } from '@/constants/colors';
import {
  loadWeeklySlots,
  syncWeeklySchedule,
  regenerateFutureEvents,
  type WeeklySlot,
} from '@/lib/schedule';
import { WeekScheduleEditor } from '@/components/WeekScheduleEditor';

const CATEGORIES: { value: WorkoutCategory; label: string }[] = [
  { value: 'training_strength', label: 'Kraft' },
  { value: 'training_plyo', label: 'Plyo' },
  { value: 'training_core', label: 'Core' },
  { value: 'mobility', label: 'Mobility' },
  { value: 'cardio', label: 'Cardio' },
  { value: 'other', label: 'Sonstiges' },
];

interface DraftExercise {
  _localId: string;
  id?: string; // workout_exercises.id (falls existierend)
  exercise_id: string;
  exercise: Exercise;
  sets: number | null;
  reps: number | null;
  duration_sec: number | null;
  rest_sec: number | null;
  notes: string | null;
  _delete?: boolean;
}

export default function WorkoutsSettingsScreen() {
  const [list, setList] = useState<Workout[]>([]);
  const [countById, setCountById] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | 'new' | null>(null);

  const load = useCallback(async () => {
    const [{ data: w, error: e1 }, { data: we, error: e2 }] = await Promise.all([
      supabase.from('workouts').select('*').order('name'),
      supabase.from('workout_exercises').select('workout_id, is_alternative'),
    ]);
    if (e1) Alert.alert('Fehler', e1.message);
    if (e2) console.warn(e2);
    setList((w ?? []) as Workout[]);
    const counts: Record<string, number> = {};
    for (const row of (we ?? []) as { workout_id: string; is_alternative: boolean }[]) {
      if (!row.is_alternative) counts[row.workout_id] = (counts[row.workout_id] ?? 0) + 1;
    }
    setCountById(counts);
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

  async function deleteWorkout(w: Workout) {
    const confirm = await new Promise<boolean>((resolve) => {
      Alert.alert(
        'Workout löschen?',
        `„${w.name}" und alle zukünftigen geplanten Events werden gelöscht. Abgeschlossene Logs bleiben in der DB, sind aber nicht mehr über die Liste erreichbar.`,
        [
          { text: 'Abbrechen', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Löschen', style: 'destructive', onPress: () => resolve(true) },
        ],
      );
    });
    if (!confirm) return;
    const { error } = await supabase.from('workouts').delete().eq('id', w.id);
    if (error) {
      Alert.alert('Fehler', error.message);
      return;
    }
    load();
  }

  return (
    <View className="flex-1 bg-bg">
      <Stack.Screen
        options={{
          headerTitle: 'Workouts',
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
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 100 }}>
          {list.length === 0 ? (
            <Text className="rounded-xl border-[0.5px] border-border bg-surface px-4 py-6 text-center text-small text-text-tertiary">
              Noch keine Workouts angelegt.
            </Text>
          ) : (
            list.map((w) => (
              <View key={w.id} className="mb-2 rounded-2xl border-[0.5px] border-border bg-surface p-4">
                <View className="flex-row items-center">
                  <View
                    style={{
                      width: 3,
                      alignSelf: 'stretch',
                      backgroundColor: workoutCategoryColor(w.category),
                      borderRadius: 2,
                      marginRight: 12,
                    }}
                  />
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => setEditingId(w.id)}
                    className="flex-1"
                  >
                    <Text className="text-body font-medium text-text">{w.name}</Text>
                    <Text className="text-caption text-text-tertiary">
                      {CATEGORIES.find((c) => c.value === w.category)?.label ?? w.category} ·{' '}
                      {countById[w.id] ?? 0} Übungen
                      {!w.is_active ? ' · inaktiv' : ''}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => deleteWorkout(w)} className="p-1">
                    <Ionicons name="trash-outline" size={18} color={colors.danger} />
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </ScrollView>
      )}

      <SafeAreaView edges={['bottom']} className="absolute inset-x-0 bottom-0 bg-bg">
        <View className="border-t-[0.5px] border-border px-5 py-3">
          <TouchableOpacity
            onPress={() => setEditingId('new')}
            activeOpacity={0.8}
            className="items-center rounded-2xl bg-success px-4 py-4"
          >
            <Text className="text-body font-semibold text-bg">Neues Workout</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      {editingId ? (
        <WorkoutEditorModal
          workoutId={editingId === 'new' ? null : editingId}
          onClose={() => setEditingId(null)}
          onSaved={() => {
            setEditingId(null);
            load();
          }}
        />
      ) : null}
    </View>
  );
}

function WorkoutEditorModal({
  workoutId,
  onClose,
  onSaved,
}: {
  workoutId: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [workout, setWorkout] = useState<Partial<Workout>>({
    name: '',
    category: 'training_strength',
    location: '',
    estimated_duration_min: null,
    description: '',
    is_active: true,
  });
  const [exercises, setExercises] = useState<DraftExercise[]>([]);
  const [slots, setSlots] = useState<WeeklySlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      if (!workoutId) {
        setLoading(false);
        return;
      }
      const [{ data: w }, { data: we }, loadedSlots] = await Promise.all([
        supabase.from('workouts').select('*').eq('id', workoutId).single(),
        supabase
          .from('workout_exercises')
          .select('*, exercise:exercises(*)')
          .eq('workout_id', workoutId)
          .eq('is_alternative', false)
          .order('sort_order'),
        loadWeeklySlots('workout', workoutId),
      ]);
      if (!mounted) return;
      if (w) setWorkout(w as Workout);
      setExercises(
        ((we ?? []) as (WorkoutExercise & { exercise: Exercise })[]).map((row) => ({
          _localId: row.id,
          id: row.id,
          exercise_id: row.exercise_id,
          exercise: row.exercise,
          sets: row.sets,
          reps: row.reps,
          duration_sec: row.duration_sec,
          rest_sec: row.rest_sec,
          notes: row.notes,
        })),
      );
      setSlots(loadedSlots);
      setLoading(false);
    })();
    return () => {
      mounted = false;
    };
  }, [workoutId]);

  function patchWorkout<K extends keyof Workout>(key: K, value: Workout[K]) {
    setWorkout((prev) => ({ ...prev, [key]: value }));
  }

  function patchExercise(localId: string, patch: Partial<DraftExercise>) {
    setExercises((prev) => prev.map((e) => (e._localId === localId ? { ...e, ...patch } : e)));
  }

  function move(localId: string, dir: -1 | 1) {
    setExercises((prev) => {
      const visible = prev.filter((e) => !e._delete);
      const idx = visible.findIndex((e) => e._localId === localId);
      if (idx < 0) return prev;
      const swapWith = idx + dir;
      if (swapWith < 0 || swapWith >= visible.length) return prev;
      const reordered = [...visible];
      [reordered[idx], reordered[swapWith]] = [reordered[swapWith], reordered[idx]];
      // gelöschte hinten anhängen, Reihenfolge der sichtbaren zählt
      return [...reordered, ...prev.filter((e) => e._delete)];
    });
  }

  function addExercise(ex: Exercise) {
    setExercises((prev) => [
      ...prev,
      {
        _localId: `new-${Date.now()}`,
        exercise_id: ex.id,
        exercise: ex,
        sets: ex.default_unit === 'reps' ? 3 : null,
        reps: ex.default_unit === 'reps' ? 8 : null,
        duration_sec: ex.default_unit !== 'reps' ? 30 : null,
        rest_sec: 90,
        notes: null,
      },
    ]);
    setPickerOpen(false);
  }

  async function save() {
    const name = workout.name?.trim();
    if (!name) {
      Alert.alert('Hinweis', 'Bitte einen Namen angeben.');
      return;
    }
    setSaving(true);

    // 1. Workout upsert
    const payload = {
      name,
      category: workout.category ?? 'training_strength',
      location: workout.location?.trim() || null,
      estimated_duration_min: workout.estimated_duration_min ?? null,
      description: workout.description?.trim() || null,
      is_active: workout.is_active ?? true,
    };
    let id = workoutId;
    if (id) {
      const { error } = await supabase.from('workouts').update(payload).eq('id', id);
      if (error) {
        setSaving(false);
        Alert.alert('Fehler', error.message);
        return;
      }
    } else {
      const { data, error } = await supabase.from('workouts').insert(payload).select('id').single();
      if (error || !data) {
        setSaving(false);
        Alert.alert('Fehler', error?.message ?? 'Konnte nicht anlegen');
        return;
      }
      id = data.id;
    }

    // 2. Übungen synchronisieren
    const visible = exercises.filter((e) => !e._delete);
    for (let i = 0; i < visible.length; i++) {
      const e = visible[i];
      const exPayload = {
        workout_id: id,
        exercise_id: e.exercise_id,
        sort_order: i,
        sets: e.sets,
        reps: e.reps,
        duration_sec: e.duration_sec,
        rest_sec: e.rest_sec,
        notes: e.notes,
        is_alternative: false,
      };
      if (e.id) {
        const { error } = await supabase.from('workout_exercises').update(exPayload).eq('id', e.id);
        if (error) console.warn('we update:', error.message);
      } else {
        const { error } = await supabase.from('workout_exercises').insert(exPayload);
        if (error) console.warn('we insert:', error.message);
      }
    }
    for (const e of exercises.filter((e) => e._delete && e.id)) {
      const { error } = await supabase.from('workout_exercises').delete().eq('id', e.id!);
      if (error) console.warn('we delete:', error.message);
    }

    // 3. Wochenplan + Events
    const { error: schedErr } = await syncWeeklySchedule('workout', id!, slots);
    if (schedErr) {
      setSaving(false);
      Alert.alert('Fehler', schedErr);
      return;
    }
    const { error: regenErr } = await regenerateFutureEvents('workout', id!);
    setSaving(false);
    if (regenErr) {
      Alert.alert('Hinweis', `Gespeichert, aber Events-Neugenerierung meldete: ${regenErr}`);
    }
    onSaved();
  }

  const visibleExercises = exercises.filter((e) => !e._delete);

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 bg-bg">
        <SafeAreaView edges={['top']} className="bg-bg">
          <View className="flex-row items-center justify-between border-b-[0.5px] border-border px-5 py-3">
            <TouchableOpacity onPress={onClose} disabled={saving}>
              <Text className="text-body text-text-secondary">Abbrechen</Text>
            </TouchableOpacity>
            <Text className="text-body font-semibold text-text">{workoutId ? 'Bearbeiten' : 'Neu'}</Text>
            <TouchableOpacity onPress={save} disabled={saving || loading}>
              {saving ? (
                <ActivityIndicator color={colors.text} />
              ) : (
                <Text className="text-body font-semibold text-success">Speichern</Text>
              )}
            </TouchableOpacity>
          </View>
        </SafeAreaView>

        {loading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator color={colors.text} />
          </View>
        ) : (
          <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
            <Text className="mb-1 text-small text-text-secondary">Name</Text>
            <TextInput
              value={workout.name ?? ''}
              onChangeText={(v) => patchWorkout('name', v)}
              placeholder="z.B. Beintag Workplace Gym"
              placeholderTextColor={colors.textTertiary}
              className="mb-4 rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
            />

            <Text className="mb-2 text-small text-text-secondary">Kategorie</Text>
            <View className="mb-4 flex-row flex-wrap gap-2">
              {CATEGORIES.map((c) => (
                <TouchableOpacity
                  key={c.value}
                  onPress={() => patchWorkout('category', c.value)}
                  activeOpacity={0.7}
                  className={`rounded-full border-[0.5px] px-3 py-1.5 ${workout.category === c.value ? 'border-success bg-success/10' : 'border-border bg-surface'}`}
                >
                  <Text
                    className={`text-small ${workout.category === c.value ? 'text-success' : 'text-text'}`}
                  >
                    {c.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View className="mb-4 flex-row gap-3">
              <View className="flex-1">
                <Text className="mb-1 text-small text-text-secondary">Ort</Text>
                <TextInput
                  value={workout.location ?? ''}
                  onChangeText={(v) => patchWorkout('location', v)}
                  placeholder="optional"
                  placeholderTextColor={colors.textTertiary}
                  className="rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
                />
              </View>
              <View className="w-28">
                <Text className="mb-1 text-small text-text-secondary">Dauer (min)</Text>
                <TextInput
                  value={workout.estimated_duration_min?.toString() ?? ''}
                  onChangeText={(v) => patchWorkout('estimated_duration_min', v ? Number(v) : null)}
                  keyboardType="numeric"
                  placeholder="–"
                  placeholderTextColor={colors.textTertiary}
                  className="rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
                />
              </View>
            </View>

            <Text className="mb-1 text-small text-text-secondary">Beschreibung</Text>
            <TextInput
              value={workout.description ?? ''}
              onChangeText={(v) => patchWorkout('description', v)}
              multiline
              placeholderTextColor={colors.textTertiary}
              className="mb-5 min-h-[50px] rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
            />

            {/* Übungen */}
            <View className="mb-2 flex-row items-center justify-between">
              <Text className="text-heading font-semibold text-text">Übungen</Text>
              <TouchableOpacity
                onPress={() => setPickerOpen(true)}
                className="flex-row items-center gap-1 rounded-full bg-surface px-3 py-1.5"
              >
                <Ionicons name="add" size={14} color={colors.text} />
                <Text className="text-caption text-text">Hinzufügen</Text>
              </TouchableOpacity>
            </View>

            {visibleExercises.length === 0 ? (
              <Text className="mb-4 rounded-xl border-[0.5px] border-border bg-surface px-4 py-3 text-small text-text-tertiary">
                Noch keine Übungen.
              </Text>
            ) : (
              visibleExercises.map((e, idx) => (
                <ExerciseRow
                  key={e._localId}
                  draft={e}
                  isFirst={idx === 0}
                  isLast={idx === visibleExercises.length - 1}
                  onPatch={(p) => patchExercise(e._localId, p)}
                  onDelete={() => patchExercise(e._localId, { _delete: true })}
                  onMoveUp={() => move(e._localId, -1)}
                  onMoveDown={() => move(e._localId, 1)}
                />
              ))
            )}

            {/* Wochenplan */}
            <Text className="mb-2 mt-4 text-heading font-semibold text-text">Wochenplan</Text>
            <Text className="mb-3 text-caption text-text-tertiary">
              An welchen Wochentagen findet dies statt?
            </Text>
            <WeekScheduleEditor slots={slots} onChange={setSlots} />
          </ScrollView>
        )}

        <ExercisePickerModal
          visible={pickerOpen}
          onClose={() => setPickerOpen(false)}
          onPick={addExercise}
        />
      </View>
    </Modal>
  );
}

function ExerciseRow({
  draft,
  isFirst,
  isLast,
  onPatch,
  onDelete,
  onMoveUp,
  onMoveDown,
}: {
  draft: DraftExercise;
  isFirst: boolean;
  isLast: boolean;
  onPatch: (p: Partial<DraftExercise>) => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}) {
  const isReps = draft.exercise.default_unit === 'reps' || draft.exercise.default_unit == null;
  return (
    <View className="mb-2 rounded-2xl border-[0.5px] border-border bg-surface p-3">
      <View className="flex-row items-center">
        <View className="mr-2">
          <TouchableOpacity onPress={onMoveUp} disabled={isFirst} className="p-0.5">
            <Ionicons
              name="chevron-up"
              size={18}
              color={isFirst ? colors.border : colors.textSecondary}
            />
          </TouchableOpacity>
          <TouchableOpacity onPress={onMoveDown} disabled={isLast} className="p-0.5">
            <Ionicons
              name="chevron-down"
              size={18}
              color={isLast ? colors.border : colors.textSecondary}
            />
          </TouchableOpacity>
        </View>
        <Text className="flex-1 text-body text-text">{draft.exercise.name}</Text>
        <TouchableOpacity onPress={onDelete} className="p-1">
          <Ionicons name="trash-outline" size={18} color={colors.danger} />
        </TouchableOpacity>
      </View>

      <View className="mt-2 flex-row gap-2">
        {isReps ? (
          <>
            <NumField label="Sätze" value={draft.sets} onChange={(v) => onPatch({ sets: v })} />
            <NumField label="Reps" value={draft.reps} onChange={(v) => onPatch({ reps: v })} />
          </>
        ) : (
          <NumField
            label="Dauer (s)"
            value={draft.duration_sec}
            onChange={(v) => onPatch({ duration_sec: v })}
          />
        )}
        <NumField label="Pause (s)" value={draft.rest_sec} onChange={(v) => onPatch({ rest_sec: v })} />
      </View>
    </View>
  );
}

function NumField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
}) {
  return (
    <View className="flex-1">
      <Text className="mb-1 text-caption text-text-tertiary">{label}</Text>
      <TextInput
        value={value?.toString() ?? ''}
        onChangeText={(v) => onChange(v ? Number(v) : null)}
        keyboardType="numeric"
        placeholder="–"
        placeholderTextColor={colors.textTertiary}
        className="rounded-lg border-[0.5px] border-border bg-surface-elevated px-2 py-1.5 text-center text-body text-text"
      />
    </View>
  );
}

function ExercisePickerModal({
  visible,
  onClose,
  onPick,
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (ex: Exercise) => void;
}) {
  const [all, setAll] = useState<Exercise[]>([]);
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setQuery('');
    setCreating(false);
    setNewName('');
    supabase
      .from('exercises')
      .select('*')
      .order('name')
      .then(({ data }) => setAll((data ?? []) as Exercise[]));
  }, [visible]);

  const filtered = query
    ? all.filter((e) => e.name.toLowerCase().includes(query.toLowerCase()))
    : all;

  async function createAndPick() {
    const name = newName.trim();
    if (!name) return;
    setBusy(true);
    const { data, error } = await supabase
      .from('exercises')
      .insert({ name, default_unit: 'reps' })
      .select()
      .single();
    setBusy(false);
    if (error || !data) {
      Alert.alert('Fehler', error?.message ?? 'Konnte Übung nicht anlegen');
      return;
    }
    onPick(data as Exercise);
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/60">
        <View className="max-h-[80%] rounded-t-3xl bg-surface-elevated p-5 pb-8">
          <View className="mb-4 flex-row items-center justify-between">
            <Text className="text-heading font-semibold text-text">Übung hinzufügen</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={26} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {creating ? (
            <View>
              <Text className="mb-1 text-small text-text-secondary">Name der neuen Übung</Text>
              <TextInput
                value={newName}
                onChangeText={setNewName}
                autoFocus
                placeholder="z.B. Bulgarian Split Squat"
                placeholderTextColor={colors.textTertiary}
                className="mb-4 rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
              />
              <View className="flex-row gap-3">
                <TouchableOpacity
                  onPress={() => setCreating(false)}
                  className="flex-1 items-center rounded-2xl border-[0.5px] border-border bg-surface px-4 py-3"
                >
                  <Text className="text-body text-text">Zurück</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={createAndPick}
                  disabled={busy}
                  className="flex-1 items-center rounded-2xl bg-success px-4 py-3"
                >
                  {busy ? (
                    <ActivityIndicator color={colors.bg} />
                  ) : (
                    <Text className="text-body font-semibold text-bg">Anlegen</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <>
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Suchen…"
                placeholderTextColor={colors.textTertiary}
                className="mb-3 rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
              />
              <TouchableOpacity
                onPress={() => setCreating(true)}
                className="mb-3 flex-row items-center gap-2 rounded-xl border-[0.5px] border-success/40 bg-success/10 px-4 py-3"
              >
                <Ionicons name="add-circle-outline" size={18} color={colors.success} />
                <Text className="text-body text-success">Neue Übung anlegen</Text>
              </TouchableOpacity>
              <ScrollView>
                {filtered.map((e) => (
                  <TouchableOpacity
                    key={e.id}
                    onPress={() => onPick(e)}
                    activeOpacity={0.7}
                    className="mb-2 rounded-xl border-[0.5px] border-border bg-surface px-4 py-3"
                  >
                    <Text className="text-body text-text">{e.name}</Text>
                    {e.category ? (
                      <Text className="text-caption text-text-tertiary">{e.category}</Text>
                    ) : null}
                  </TouchableOpacity>
                ))}
                {filtered.length === 0 ? (
                  <Text className="py-4 text-center text-small text-text-tertiary">
                    Keine Treffer.
                  </Text>
                ) : null}
              </ScrollView>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}
