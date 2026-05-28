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
import type { Supplement } from '@/lib/types';
import { colors } from '@/constants/colors';

export default function SupplementsSettingsScreen() {
  const [list, setList] = useState<Supplement[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Partial<Supplement> | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('supplements')
      .select('*')
      .order('sort_order')
      .order('name');
    if (error) {
      Alert.alert('Fehler', error.message);
      setList([]);
    } else {
      setList((data ?? []) as Supplement[]);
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

  async function deleteSupplement(s: Supplement) {
    const confirm = await new Promise<boolean>((resolve) => {
      Alert.alert(
        'Supplement löschen?',
        `„${s.name}" und alle Einnahme-Logs werden unwiderruflich gelöscht.`,
        [
          { text: 'Abbrechen', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Löschen', style: 'destructive', onPress: () => resolve(true) },
        ],
      );
    });
    if (!confirm) return;
    const { error } = await supabase.from('supplements').delete().eq('id', s.id);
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
          headerTitle: 'Supplements verwalten',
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
              Noch keine Supplements angelegt.
            </Text>
          ) : (
            list.map((s) => (
              <View
                key={s.id}
                className="mb-2 rounded-2xl border-[0.5px] border-border bg-surface p-4"
              >
                <View className="flex-row items-start justify-between">
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => setEditing({ ...s })}
                    className="flex-1 pr-3"
                  >
                    <Text className="text-body font-medium text-text">{s.name}</Text>
                    {s.default_dose || s.default_timing ? (
                      <Text className="text-caption text-text-tertiary">
                        {[s.default_dose, s.default_timing].filter(Boolean).join(' · ')}
                      </Text>
                    ) : null}
                    {!s.is_active ? (
                      <Text className="mt-0.5 text-caption text-warning">inaktiv</Text>
                    ) : null}
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => deleteSupplement(s)}
                    className="p-1"
                    accessibilityLabel="Supplement löschen"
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
            onPress={() =>
              setEditing({
                name: '',
                default_dose: '',
                default_timing: '',
                notes: '',
                is_active: true,
                sort_order: list.length,
              })
            }
            activeOpacity={0.8}
            className="items-center rounded-2xl bg-success px-4 py-4"
          >
            <Text className="text-body font-semibold text-bg">Neues Supplement</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      <SupplementEditorModal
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

function SupplementEditorModal({
  draft,
  onClose,
  onSaved,
}: {
  draft: Partial<Supplement> | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [local, setLocal] = useState<Partial<Supplement> | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLocal(draft);
  }, [draft]);

  const visible = !!draft;
  if (!local) return <Modal visible={false} transparent><View /></Modal>;

  function patch<K extends keyof Supplement>(key: K, value: Supplement[K]) {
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
      default_dose: local.default_dose?.trim() || null,
      default_timing: local.default_timing?.trim() || null,
      notes: local.notes?.trim() || null,
      is_active: local.is_active ?? true,
      sort_order: local.sort_order ?? 0,
    };
    const { error } = local.id
      ? await supabase.from('supplements').update(payload).eq('id', local.id)
      : await supabase.from('supplements').insert(payload);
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
            <Text className="text-body font-semibold text-text">
              {local.id ? 'Bearbeiten' : 'Neu'}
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
            value={local.name ?? ''}
            onChangeText={(v) => patch('name', v)}
            placeholder="z.B. Magnesium"
            placeholderTextColor={colors.textTertiary}
            className="mb-4 rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
          />

          <Text className="mb-1 text-small text-text-secondary">Standard-Dosis</Text>
          <TextInput
            value={local.default_dose ?? ''}
            onChangeText={(v) => patch('default_dose', v)}
            placeholder="z.B. 300-400 mg"
            placeholderTextColor={colors.textTertiary}
            className="mb-4 rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
          />

          <Text className="mb-1 text-small text-text-secondary">Standard-Timing</Text>
          <TextInput
            value={local.default_timing ?? ''}
            onChangeText={(v) => patch('default_timing', v)}
            placeholder="z.B. abends"
            placeholderTextColor={colors.textTertiary}
            className="mb-4 rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
          />

          <Text className="mb-1 text-small text-text-secondary">Notiz</Text>
          <TextInput
            value={local.notes ?? ''}
            onChangeText={(v) => patch('notes', v)}
            multiline
            placeholderTextColor={colors.textTertiary}
            className="mb-4 min-h-[60px] rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
          />

          <View className="flex-row items-center justify-between rounded-xl border-[0.5px] border-border bg-surface px-3 py-3">
            <Text className="text-body text-text">Auf Stats-Seite anzeigen</Text>
            <TouchableOpacity
              onPress={() => patch('is_active', !(local.is_active ?? true))}
              activeOpacity={0.7}
              className={`h-7 w-12 justify-center rounded-full px-1 ${local.is_active !== false ? 'bg-success' : 'bg-surface-elevated'}`}
            >
              <View
                className="h-5 w-5 rounded-full bg-bg"
                style={{ alignSelf: local.is_active !== false ? 'flex-end' : 'flex-start' }}
              />
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
