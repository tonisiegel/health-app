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
import { useFocusEffect, useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { supabase } from '@/lib/supabase';
import type { Problem, Symptom, SymptomInputType } from '@/lib/types';
import { colors } from '@/constants/colors';

interface EditState {
  problem: Partial<Problem> & { id?: string };
  symptoms: (Partial<Symptom> & { _localId: string; _delete?: boolean })[];
}

export default function ProblemsSettingsScreen() {
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const router = useRouter();
  const [problems, setProblems] = useState<Problem[]>([]);
  const [symptomsByProblem, setSymptomsByProblem] = useState<Record<string, Symptom[]>>({});
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<EditState | null>(null);

  const load = useCallback(async () => {
    const [{ data: prob, error: e1 }, { data: sym, error: e2 }] = await Promise.all([
      supabase.from('problems').select('*').order('sort_order').order('name'),
      supabase.from('symptoms').select('*').order('sort_order'),
    ]);
    if (e1) Alert.alert('Fehler', e1.message);
    if (e2) console.warn(e2);
    const probs = (prob ?? []) as Problem[];
    setProblems(probs);
    const grouped: Record<string, Symptom[]> = {};
    for (const s of (sym ?? []) as Symptom[]) {
      (grouped[s.problem_id] ??= []).push(s);
    }
    setSymptomsByProblem(grouped);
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

  // Wenn der Detail-Screen mit ?focus=<id> hierher navigiert, direkt editieren.
  useEffect(() => {
    if (!focus || loading) return;
    const p = problems.find((pp) => pp.id === focus);
    if (p) openEdit(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, loading, problems]);

  function openEdit(p: Problem | null) {
    if (!p) {
      setEditing({
        problem: {
          name: '',
          description: '',
          check_in_time: '21:00',
          check_in_enabled: true,
          status: 'active',
          sort_order: problems.length,
        },
        symptoms: [],
      });
      return;
    }
    setEditing({
      problem: { ...p },
      symptoms: (symptomsByProblem[p.id] ?? []).map((s) => ({ ...s, _localId: s.id })),
    });
  }

  async function deleteProblem(p: Problem) {
    const confirm = await new Promise<boolean>((resolve) => {
      Alert.alert(
        'Problem löschen?',
        `„${p.name}" und alle zugehörigen Check-ins werden unwiderruflich gelöscht.`,
        [
          { text: 'Abbrechen', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Löschen', style: 'destructive', onPress: () => resolve(true) },
        ],
      );
    });
    if (!confirm) return;
    const { error } = await supabase.from('problems').delete().eq('id', p.id);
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
          headerBackTitle: '',
          headerTitle: 'Probleme verwalten',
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
          {problems.length === 0 ? (
            <Text className="rounded-xl border-[0.5px] border-border bg-surface px-4 py-6 text-center text-small text-text-tertiary">
              Noch keine Probleme angelegt.
            </Text>
          ) : (
            problems.map((p) => (
              <View
                key={p.id}
                className="mb-2 rounded-2xl border-[0.5px] border-border bg-surface p-4"
              >
                <View className="flex-row items-start justify-between">
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => openEdit(p)}
                    className="flex-1 pr-3"
                  >
                    <Text className="text-body font-medium text-text">{p.name}</Text>
                    <Text className="text-caption text-text-tertiary">
                      {(symptomsByProblem[p.id] ?? []).length} Symptome ·{' '}
                      {p.status === 'solved' ? 'gelöst' : 'aktiv'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => deleteProblem(p)}
                    className="p-1"
                    accessibilityLabel="Problem löschen"
                  >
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
            onPress={() => openEdit(null)}
            activeOpacity={0.8}
            className="items-center rounded-2xl bg-success px-4 py-4"
          >
            <Text className="text-body font-semibold text-bg">Neues Problem</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      <EditorModal
        state={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          load();
          // Wenn wir via ?focus= hier sind, den Param entfernen damit der Effekt nicht
          // sofort wieder aufgeht.
          if (focus) router.setParams({ focus: undefined });
        }}
      />
    </View>
  );
}

interface EditorModalProps {
  state: EditState | null;
  onClose: () => void;
  onSaved: () => void;
}

function EditorModal({ state, onClose, onSaved }: EditorModalProps) {
  const [local, setLocal] = useState<EditState | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLocal(state);
  }, [state]);

  if (!local) {
    return (
      <Modal visible={false} transparent>
        <View />
      </Modal>
    );
  }

  const visible = !!state;

  function patchProblem<K extends keyof Problem>(key: K, value: Problem[K]) {
    setLocal((prev) =>
      prev ? { ...prev, problem: { ...prev.problem, [key]: value } } : prev,
    );
  }

  function addSymptom() {
    setLocal((prev) =>
      prev
        ? {
            ...prev,
            symptoms: [
              ...prev.symptoms,
              {
                _localId: `new-${Date.now()}`,
                name: '',
                input_type: 'scale_0_10',
                scale_min: 0,
                scale_max: 10,
                sort_order: prev.symptoms.length,
                is_active: true,
              },
            ],
          }
        : prev,
    );
  }

  function patchSymptom(localId: string, patch: Partial<Symptom> & { _delete?: boolean }) {
    setLocal((prev) =>
      prev
        ? {
            ...prev,
            symptoms: prev.symptoms.map((s) => (s._localId === localId ? { ...s, ...patch } : s)),
          }
        : prev,
    );
  }

  async function save() {
    if (!local) return;
    const name = local.problem.name?.trim();
    if (!name) {
      Alert.alert('Hinweis', 'Bitte einen Namen angeben.');
      return;
    }
    setSaving(true);

    // 1. Problem upsert
    let problemId = local.problem.id;
    const probPayload = {
      name,
      description: local.problem.description?.trim() || null,
      status: local.problem.status ?? 'active',
      check_in_time: local.problem.check_in_time || null,
      check_in_enabled: local.problem.check_in_enabled ?? true,
      sort_order: local.problem.sort_order ?? 0,
    };
    if (problemId) {
      const { error } = await supabase.from('problems').update(probPayload).eq('id', problemId);
      if (error) {
        setSaving(false);
        Alert.alert('Fehler', error.message);
        return;
      }
    } else {
      const { data, error } = await supabase
        .from('problems')
        .insert(probPayload)
        .select('id')
        .single();
      if (error || !data) {
        setSaving(false);
        Alert.alert('Fehler', error?.message ?? 'Konnte Problem nicht anlegen');
        return;
      }
      problemId = data.id;
    }

    // 2. Symptome durchgehen: delete / update / insert
    for (const s of local.symptoms) {
      if (s._delete) {
        if (s.id) {
          const { error } = await supabase.from('symptoms').delete().eq('id', s.id);
          if (error) console.warn('symptom delete:', error.message);
        }
        continue;
      }
      if (!s.name?.trim()) continue;
      const sPayload = {
        problem_id: problemId,
        name: s.name.trim(),
        input_type: s.input_type ?? 'scale_0_10',
        scale_min: s.scale_min ?? 0,
        scale_max: s.scale_max ?? 10,
        sort_order: s.sort_order ?? 0,
        is_active: s.is_active ?? true,
      };
      if (s.id) {
        const { error } = await supabase.from('symptoms').update(sPayload).eq('id', s.id);
        if (error) console.warn('symptom update:', error.message);
      } else {
        const { error } = await supabase.from('symptoms').insert(sPayload);
        if (error) console.warn('symptom insert:', error.message);
      }
    }

    setSaving(false);
    onSaved();
  }

  const visibleSymptoms = local.symptoms.filter((s) => !s._delete);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 bg-bg">
        <SafeAreaView edges={['top']} className="bg-bg">
          <View className="flex-row items-center justify-between border-b-[0.5px] border-border px-5 py-3">
            <TouchableOpacity onPress={onClose} disabled={saving}>
              <Text className="text-body text-text-secondary">Abbrechen</Text>
            </TouchableOpacity>
            <Text className="text-body font-semibold text-text">
              {local.problem.id ? 'Bearbeiten' : 'Neu'}
            </Text>
            <TouchableOpacity onPress={save} disabled={saving}>
              {saving ? (
                <ActivityIndicator color={colors.text} />
              ) : (
                <Text className="text-body font-semibold text-success">Speichern</Text>
              )}
            </TouchableOpacity>
          </View>
        </SafeAreaView>

        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
          <Text className="mb-1 text-small text-text-secondary">Name</Text>
          <TextInput
            value={local.problem.name ?? ''}
            onChangeText={(v) => patchProblem('name', v)}
            placeholder="z.B. Ellenbogen rechts"
            placeholderTextColor={colors.textTertiary}
            className="mb-4 rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
          />

          <Text className="mb-1 text-small text-text-secondary">Beschreibung</Text>
          <TextInput
            value={local.problem.description ?? ''}
            onChangeText={(v) => patchProblem('description', v)}
            multiline
            placeholder="Kontext, Diagnose, Notizen…"
            placeholderTextColor={colors.textTertiary}
            className="mb-4 min-h-[60px] rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
          />

          <Text className="mb-1 text-small text-text-secondary">Check-in-Zeit (HH:MM)</Text>
          <TextInput
            value={local.problem.check_in_time ?? ''}
            onChangeText={(v) => patchProblem('check_in_time', v)}
            placeholder="21:00"
            placeholderTextColor={colors.textTertiary}
            className="mb-4 rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
          />

          <View className="mb-4 flex-row items-center justify-between rounded-xl border-[0.5px] border-border bg-surface px-3 py-3">
            <Text className="text-body text-text">Check-ins aktiv</Text>
            <TouchableOpacity
              onPress={() => patchProblem('check_in_enabled', !(local.problem.check_in_enabled ?? true))}
              activeOpacity={0.7}
              className={`h-7 w-12 justify-center rounded-full px-1 ${local.problem.check_in_enabled !== false ? 'bg-success' : 'bg-surface-elevated'}`}
            >
              <View
                className="h-5 w-5 rounded-full bg-bg"
                style={{ alignSelf: local.problem.check_in_enabled !== false ? 'flex-end' : 'flex-start' }}
              />
            </TouchableOpacity>
          </View>

          <View className="mb-2 flex-row items-center justify-between">
            <Text className="text-heading font-semibold text-text">Symptome</Text>
            <TouchableOpacity
              onPress={addSymptom}
              className="flex-row items-center gap-1 rounded-full bg-surface px-3 py-1.5"
            >
              <Ionicons name="add" size={14} color={colors.text} />
              <Text className="text-caption text-text">Hinzufügen</Text>
            </TouchableOpacity>
          </View>

          {visibleSymptoms.length === 0 ? (
            <Text className="rounded-xl border-[0.5px] border-border bg-surface px-4 py-3 text-small text-text-tertiary">
              Mindestens ein Symptom hinzufügen.
            </Text>
          ) : (
            visibleSymptoms.map((s) => <SymptomEditor key={s._localId} symptom={s} onChange={patchSymptom} />)
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

interface SymptomEditorProps {
  symptom: Partial<Symptom> & { _localId: string };
  onChange: (localId: string, patch: Partial<Symptom> & { _delete?: boolean }) => void;
}

function SymptomEditor({ symptom, onChange }: SymptomEditorProps) {
  const type: SymptomInputType = symptom.input_type ?? 'scale_0_10';

  return (
    <View className="mb-3 rounded-2xl border-[0.5px] border-border bg-surface p-3">
      <View className="flex-row items-center gap-2">
        <TextInput
          value={symptom.name ?? ''}
          onChangeText={(v) => onChange(symptom._localId, { name: v })}
          placeholder="Symptom-Name"
          placeholderTextColor={colors.textTertiary}
          className="flex-1 rounded-xl border-[0.5px] border-border bg-surface-elevated px-3 py-2 text-body text-text"
        />
        <TouchableOpacity
          onPress={() => onChange(symptom._localId, { _delete: true })}
          className="p-2"
          accessibilityLabel="Symptom entfernen"
        >
          <Ionicons name="trash-outline" size={18} color={colors.danger} />
        </TouchableOpacity>
      </View>

      <View className="mt-3 flex-row gap-2">
        <TouchableOpacity
          onPress={() => onChange(symptom._localId, { input_type: 'scale_0_10' })}
          activeOpacity={0.7}
          className={`flex-1 items-center rounded-xl border-[0.5px] py-2 ${type === 'scale_0_10' ? 'border-success bg-success/10' : 'border-border bg-surface-elevated'}`}
        >
          <Text className={`text-small ${type === 'scale_0_10' ? 'text-success' : 'text-text'}`}>
            Skala
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => onChange(symptom._localId, { input_type: 'yes_no' })}
          activeOpacity={0.7}
          className={`flex-1 items-center rounded-xl border-[0.5px] py-2 ${type === 'yes_no' ? 'border-success bg-success/10' : 'border-border bg-surface-elevated'}`}
        >
          <Text className={`text-small ${type === 'yes_no' ? 'text-success' : 'text-text'}`}>
            Ja/Nein
          </Text>
        </TouchableOpacity>
      </View>

      {type === 'scale_0_10' ? (
        <View className="mt-3 flex-row gap-2">
          <View className="flex-1">
            <Text className="mb-1 text-caption text-text-tertiary">Min</Text>
            <TextInput
              value={(symptom.scale_min ?? 0).toString()}
              onChangeText={(v) =>
                onChange(symptom._localId, { scale_min: Number(v) || 0 })
              }
              keyboardType="numeric"
              className="rounded-xl border-[0.5px] border-border bg-surface-elevated px-3 py-2 text-body text-text"
            />
          </View>
          <View className="flex-1">
            <Text className="mb-1 text-caption text-text-tertiary">Max</Text>
            <TextInput
              value={(symptom.scale_max ?? 10).toString()}
              onChangeText={(v) =>
                onChange(symptom._localId, { scale_max: Number(v) || 10 })
              }
              keyboardType="numeric"
              className="rounded-xl border-[0.5px] border-border bg-surface-elevated px-3 py-2 text-body text-text"
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}
