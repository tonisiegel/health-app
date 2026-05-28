import { useCallback, useEffect, useMemo, useState } from 'react';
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
import type { Exercise } from '@/lib/types';
import { colors } from '@/constants/colors';

const UNITS = ['reps', 'sec', 'min'] as const;

export default function ExercisesSettingsScreen() {
  const [list, setList] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string | null>(null);
  const [editing, setEditing] = useState<Partial<Exercise> | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('exercises').select('*').order('name');
    if (error) Alert.alert('Fehler', error.message);
    setList((data ?? []) as Exercise[]);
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

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const e of list) if (e.category) set.add(e.category);
    return Array.from(set).sort();
  }, [list]);

  const visible = filter ? list.filter((e) => e.category === filter) : list;

  async function deleteExercise(e: Exercise) {
    const confirm = await new Promise<boolean>((resolve) => {
      Alert.alert('Übung löschen?', `„${e.name}" wird gelöscht.`, [
        { text: 'Abbrechen', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Löschen', style: 'destructive', onPress: () => resolve(true) },
      ]);
    });
    if (!confirm) return;
    const { error } = await supabase.from('exercises').delete().eq('id', e.id);
    if (error) {
      // Häufigster Fall: noch in workout_exercises referenziert (FK restrict)
      Alert.alert('Nicht möglich', 'Übung wird noch in einem Workout verwendet.');
      return;
    }
    load();
  }

  return (
    <View className="flex-1 bg-bg">
      <Stack.Screen
        options={{
          headerTitle: 'Übungs-Katalog',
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
          {categories.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingBottom: 12 }}
            >
              <FilterChip label="Alle" active={filter === null} onPress={() => setFilter(null)} />
              {categories.map((c) => (
                <FilterChip key={c} label={c} active={filter === c} onPress={() => setFilter(c)} />
              ))}
            </ScrollView>
          ) : null}

          {visible.length === 0 ? (
            <Text className="rounded-xl border-[0.5px] border-border bg-surface px-4 py-6 text-center text-small text-text-tertiary">
              Keine Übungen.
            </Text>
          ) : (
            visible.map((e) => (
              <View key={e.id} className="mb-2 rounded-2xl border-[0.5px] border-border bg-surface p-4">
                <View className="flex-row items-start justify-between">
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => setEditing({ ...e })}
                    className="flex-1 pr-3"
                  >
                    <View className="flex-row items-center gap-2">
                      <Text className="text-body font-medium text-text">{e.name}</Text>
                      {e.is_elbow_safe ? (
                        <Ionicons name="shield-checkmark" size={14} color={colors.success} />
                      ) : null}
                    </View>
                    <Text className="text-caption text-text-tertiary">
                      {[e.category, e.default_unit].filter(Boolean).join(' · ') || 'keine Kategorie'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => deleteExercise(e)} className="p-1">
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
            onPress={() =>
              setEditing({ name: '', category: '', default_unit: 'reps', notes: '', is_elbow_safe: false })
            }
            activeOpacity={0.8}
            className="items-center rounded-2xl bg-success px-4 py-4"
          >
            <Text className="text-body font-semibold text-bg">Neue Übung</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      <ExerciseEditorModal
        draft={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          load();
        }}
      />
    </View>
  );
}

function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      className={`rounded-full px-3 py-1.5 ${active ? 'bg-success/20' : 'border-[0.5px] border-border bg-surface'}`}
    >
      <Text className={`text-caption ${active ? 'text-success' : 'text-text'}`}>{label}</Text>
    </TouchableOpacity>
  );
}

function ExerciseEditorModal({
  draft,
  onClose,
  onSaved,
}: {
  draft: Partial<Exercise> | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [local, setLocal] = useState<Partial<Exercise> | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLocal(draft);
  }, [draft]);

  const visible = !!draft;
  if (!local) return <Modal visible={false} transparent><View /></Modal>;

  function patch<K extends keyof Exercise>(key: K, value: Exercise[K]) {
    setLocal((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  async function save() {
    if (!local) return;
    const name = local.name?.trim();
    if (!name) {
      Alert.alert('Hinweis', 'Bitte einen Namen angeben.');
      return;
    }
    setSaving(true);
    const payload = {
      name,
      category: local.category?.trim() || null,
      default_unit: local.default_unit || 'reps',
      notes: local.notes?.trim() || null,
      is_elbow_safe: local.is_elbow_safe ?? false,
    };
    const { error } = local.id
      ? await supabase.from('exercises').update(payload).eq('id', local.id)
      : await supabase.from('exercises').insert(payload);
    setSaving(false);
    if (error) {
      Alert.alert('Fehler', error.message);
      return;
    }
    onSaved();
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 bg-bg">
        <SafeAreaView edges={['top']} className="bg-bg">
          <View className="flex-row items-center justify-between border-b-[0.5px] border-border px-5 py-3">
            <TouchableOpacity onPress={onClose} disabled={saving}>
              <Text className="text-body text-text-secondary">Abbrechen</Text>
            </TouchableOpacity>
            <Text className="text-body font-semibold text-text">{local.id ? 'Bearbeiten' : 'Neu'}</Text>
            <TouchableOpacity onPress={save} disabled={saving}>
              {saving ? (
                <ActivityIndicator color={colors.text} />
              ) : (
                <Text className="text-body font-semibold text-success">Speichern</Text>
              )}
            </TouchableOpacity>
          </View>
        </SafeAreaView>

        <ScrollView contentContainerStyle={{ padding: 20 }}>
          <Text className="mb-1 text-small text-text-secondary">Name</Text>
          <TextInput
            value={local.name ?? ''}
            onChangeText={(v) => patch('name', v)}
            placeholder="z.B. Kniebeuge"
            placeholderTextColor={colors.textTertiary}
            className="mb-4 rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
          />

          <Text className="mb-1 text-small text-text-secondary">Kategorie</Text>
          <TextInput
            value={local.category ?? ''}
            onChangeText={(v) => patch('category', v)}
            placeholder="z.B. Beine, Pull, Push, Core, Mobility"
            placeholderTextColor={colors.textTertiary}
            className="mb-4 rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
          />

          <Text className="mb-1 text-small text-text-secondary">Standard-Einheit</Text>
          <View className="mb-4 flex-row gap-2">
            {UNITS.map((u) => (
              <TouchableOpacity
                key={u}
                onPress={() => patch('default_unit', u)}
                activeOpacity={0.7}
                className={`flex-1 items-center rounded-xl border-[0.5px] py-2 ${local.default_unit === u ? 'border-success bg-success/10' : 'border-border bg-surface'}`}
              >
                <Text className={`text-small ${local.default_unit === u ? 'text-success' : 'text-text'}`}>
                  {u === 'reps' ? 'Reps' : u === 'sec' ? 'Sekunden' : 'Minuten'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text className="mb-1 text-small text-text-secondary">Notiz / Cues</Text>
          <TextInput
            value={local.notes ?? ''}
            onChangeText={(v) => patch('notes', v)}
            multiline
            placeholderTextColor={colors.textTertiary}
            className="mb-4 min-h-[70px] rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
          />

          <View className="flex-row items-center justify-between rounded-xl border-[0.5px] border-border bg-surface px-3 py-3">
            <Text className="text-body text-text">Ellenbogen-schonend</Text>
            <TouchableOpacity
              onPress={() => patch('is_elbow_safe', !local.is_elbow_safe)}
              activeOpacity={0.7}
              className={`h-7 w-12 justify-center rounded-full px-1 ${local.is_elbow_safe ? 'bg-success' : 'bg-surface-elevated'}`}
            >
              <View
                className="h-5 w-5 rounded-full bg-bg"
                style={{ alignSelf: local.is_elbow_safe ? 'flex-end' : 'flex-start' }}
              />
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
