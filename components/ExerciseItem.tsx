import { useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  TextInput,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import type { WorkoutExerciseWithExercise, EventExerciseLog } from '@/lib/types';
import { colors } from '@/constants/colors';

interface Props {
  eventId: string;
  item: WorkoutExerciseWithExercise;
  alternatives: WorkoutExerciseWithExercise[];
  logs: EventExerciseLog[];
  onChange: () => void;
}

export function ExerciseItem({ eventId, item, alternatives, logs, onChange }: Props) {
  const [logModal, setLogModal] = useState<{ setNumber: number; existing: EventExerciseLog | null } | null>(
    null,
  );
  const [showAlts, setShowAlts] = useState(false);

  const targetSets = item.sets ?? 0;
  const itemLogs = useMemo(
    () =>
      logs
        .filter((l) => l.exercise_id === item.exercise_id)
        .sort((a, b) => a.set_number - b.set_number),
    [logs, item.exercise_id],
  );
  const doneSetNumbers = new Set(itemLogs.filter((l) => !l.is_skipped).map((l) => l.set_number));

  const spec = formatSpec(item);

  async function toggleSet(setNumber: number) {
    const existing = itemLogs.find((l) => l.set_number === setNumber);
    if (existing) {
      const { error } = await supabase.from('event_exercise_logs').delete().eq('id', existing.id);
      if (error) Alert.alert('Fehler', error.message);
      else onChange();
    } else {
      const { error } = await supabase.from('event_exercise_logs').insert({
        event_id: eventId,
        exercise_id: item.exercise_id,
        workout_exercise_id: item.id,
        set_number: setNumber,
        reps_done: item.reps ?? null,
      });
      if (error) Alert.alert('Fehler', error.message);
      else onChange();
    }
  }

  function openLog(setNumber: number) {
    const existing = itemLogs.find((l) => l.set_number === setNumber) ?? null;
    setLogModal({ setNumber, existing });
  }

  return (
    <View className="mb-3 rounded-2xl border-[0.5px] border-border bg-surface p-4">
      <View className="flex-row items-start justify-between">
        <View className="flex-1 pr-3">
          <Text className="text-body font-medium text-text">{item.exercise.name}</Text>
          {spec ? <Text className="mt-0.5 text-small text-text-secondary">{spec}</Text> : null}
          {item.notes ? (
            <Text className="mt-1 text-small italic text-text-tertiary">{item.notes}</Text>
          ) : null}
        </View>
      </View>

      {targetSets > 0 ? (
        <View className="mt-3 flex-row flex-wrap gap-2">
          {Array.from({ length: targetSets }, (_, i) => i + 1).map((n) => {
            const done = doneSetNumbers.has(n);
            return (
              <TouchableOpacity
                key={n}
                onPress={() => toggleSet(n)}
                onLongPress={() => openLog(n)}
                activeOpacity={0.7}
                className={`h-11 w-11 items-center justify-center rounded-lg border-[0.5px] ${done ? 'border-success bg-success/20' : 'border-border bg-surface-elevated'}`}
              >
                {done ? (
                  <Ionicons name="checkmark" size={18} color={colors.success} />
                ) : (
                  <Text className="text-body text-text-secondary">{n}</Text>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      ) : item.duration_sec ? (
        <TouchableOpacity
          onPress={() => toggleSet(1)}
          activeOpacity={0.7}
          className={`mt-3 self-start rounded-lg border-[0.5px] px-4 py-2 ${itemLogs.length > 0 ? 'border-success bg-success/20' : 'border-border bg-surface-elevated'}`}
        >
          <Text className={`text-body ${itemLogs.length > 0 ? 'text-success' : 'text-text'}`}>
            {itemLogs.length > 0 ? 'erledigt' : 'als erledigt markieren'}
          </Text>
        </TouchableOpacity>
      ) : null}

      {alternatives.length > 0 ? (
        <View className="mt-3">
          <TouchableOpacity
            onPress={() => setShowAlts((v) => !v)}
            activeOpacity={0.7}
            className="flex-row items-center gap-1"
          >
            <Ionicons
              name={showAlts ? 'chevron-down' : 'chevron-forward'}
              size={14}
              color={colors.textTertiary}
            />
            <Text className="text-caption text-text-tertiary">
              {alternatives.length} Alternativ{alternatives.length === 1 ? 'e' : 'en'}
            </Text>
          </TouchableOpacity>
          {showAlts
            ? alternatives.map((a) => (
                <View key={a.id} className="mt-2 rounded-lg bg-surface-elevated px-3 py-2">
                  <Text className="text-small text-text">{a.exercise.name}</Text>
                  {formatSpec(a) ? (
                    <Text className="text-caption text-text-tertiary">{formatSpec(a)}</Text>
                  ) : null}
                  {a.notes ? (
                    <Text className="text-caption italic text-text-tertiary">{a.notes}</Text>
                  ) : null}
                </View>
              ))
            : null}
        </View>
      ) : null}

      {logModal ? (
        <SetLogModal
          eventId={eventId}
          exerciseId={item.exercise_id}
          workoutExerciseId={item.id}
          setNumber={logModal.setNumber}
          existing={logModal.existing}
          defaultReps={item.reps}
          onClose={() => setLogModal(null)}
          onSaved={() => {
            setLogModal(null);
            onChange();
          }}
        />
      ) : null}
    </View>
  );
}

function formatSpec(item: WorkoutExerciseWithExercise): string {
  const parts: string[] = [];
  if (item.sets && item.reps) parts.push(`${item.sets} × ${item.reps}`);
  else if (item.sets) parts.push(`${item.sets} Sätze`);
  else if (item.reps) parts.push(`${item.reps} Reps`);
  if (item.duration_sec) parts.push(`${item.duration_sec}s`);
  if (item.rest_sec) parts.push(`${item.rest_sec}s Pause`);
  return parts.join(' · ');
}

interface SetLogProps {
  eventId: string;
  exerciseId: string;
  workoutExerciseId: string;
  setNumber: number;
  existing: EventExerciseLog | null;
  defaultReps: number | null;
  onClose: () => void;
  onSaved: () => void;
}

function SetLogModal({
  eventId,
  exerciseId,
  workoutExerciseId,
  setNumber,
  existing,
  defaultReps,
  onClose,
  onSaved,
}: SetLogProps) {
  const [reps, setReps] = useState(
    existing?.reps_done?.toString() ?? defaultReps?.toString() ?? '',
  );
  const [weight, setWeight] = useState(existing?.weight_kg?.toString() ?? '');
  const [rpe, setRpe] = useState(existing?.rpe?.toString() ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    const payload = {
      event_id: eventId,
      exercise_id: exerciseId,
      workout_exercise_id: workoutExerciseId,
      set_number: setNumber,
      reps_done: reps ? Number(reps) : null,
      weight_kg: weight ? Number(weight) : null,
      rpe: rpe ? Math.min(10, Math.max(1, Number(rpe))) : null,
      notes: notes.trim() || null,
    };
    const { error } = existing
      ? await supabase.from('event_exercise_logs').update(payload).eq('id', existing.id)
      : await supabase.from('event_exercise_logs').insert(payload);
    setSaving(false);
    if (error) {
      Alert.alert('Fehler', error.message);
      return;
    }
    onSaved();
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose} visible>
      <View className="flex-1 items-center justify-center bg-black/60 px-6">
        <View className="w-full rounded-2xl bg-surface-elevated p-5">
          <Text className="mb-3 text-heading font-semibold text-text">Satz {setNumber}</Text>

          <Field label="Reps" value={reps} onChange={setReps} keyboardType="numeric" />
          <Field label="Gewicht (kg)" value={weight} onChange={setWeight} keyboardType="numeric" />
          <Field label="RPE (1–10)" value={rpe} onChange={setRpe} keyboardType="numeric" />
          <Field label="Notiz" value={notes} onChange={setNotes} multiline />

          <View className="mt-3 flex-row gap-3">
            <TouchableOpacity
              onPress={onClose}
              className="flex-1 items-center rounded-2xl border-[0.5px] border-border bg-surface px-4 py-3"
            >
              <Text className="text-body text-text">Abbrechen</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={save}
              disabled={saving}
              className="flex-1 items-center rounded-2xl bg-success px-4 py-3"
            >
              {saving ? (
                <ActivityIndicator color={colors.bg} />
              ) : (
                <Text className="text-body font-semibold text-bg">Speichern</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Field({
  label,
  value,
  onChange,
  keyboardType,
  multiline,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  keyboardType?: 'numeric' | 'default';
  multiline?: boolean;
}) {
  return (
    <View className="mb-3">
      <Text className="mb-1 text-small text-text-secondary">{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType={keyboardType ?? 'default'}
        multiline={multiline}
        placeholderTextColor={colors.textTertiary}
        className={`rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text ${multiline ? 'min-h-[60px]' : ''}`}
      />
    </View>
  );
}
