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
import type { ExternalActivityType } from '@/lib/types';
import { colors } from '@/constants/colors';
import {
  loadWeeklySlots,
  syncWeeklySchedule,
  regenerateFutureEvents,
  type WeeklySlot,
} from '@/lib/schedule';
import { WeekScheduleEditor } from '@/components/WeekScheduleEditor';

const COLOR_OPTIONS = [
  colors.volleyball,
  colors.cardio,
  colors.hiking,
  colors.strength,
  colors.water,
  colors.activityDefault,
];

export default function ActivitiesSettingsScreen() {
  const [list, setList] = useState<ExternalActivityType[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Partial<ExternalActivityType> | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('external_activity_types')
      .select('*')
      .order('name');
    if (error) Alert.alert('Fehler', error.message);
    setList((data ?? []) as ExternalActivityType[]);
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

  async function deleteActivity(a: ExternalActivityType) {
    const confirm = await new Promise<boolean>((resolve) => {
      Alert.alert(
        'Aktivität löschen?',
        `„${a.name}" und zukünftige geplante Einträge werden gelöscht.`,
        [
          { text: 'Abbrechen', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Löschen', style: 'destructive', onPress: () => resolve(true) },
        ],
      );
    });
    if (!confirm) return;
    const { error } = await supabase.from('external_activity_types').delete().eq('id', a.id);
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
          headerTitle: 'Externe Aktivitäten',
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
              Noch keine Aktivitäten angelegt.
            </Text>
          ) : (
            list.map((a) => (
              <View key={a.id} className="mb-2 rounded-2xl border-[0.5px] border-border bg-surface p-4">
                <View className="flex-row items-center">
                  <View
                    style={{
                      width: 12,
                      height: 12,
                      borderRadius: 6,
                      backgroundColor: a.color ?? colors.activityDefault,
                      marginRight: 12,
                    }}
                  />
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => setEditing({ ...a })}
                    className="flex-1"
                  >
                    <Text className="text-body font-medium text-text">{a.name}</Text>
                    <Text className="text-caption text-text-tertiary">
                      {[a.default_location, a.default_duration_min ? `${a.default_duration_min} min` : null]
                        .filter(Boolean)
                        .join(' · ') || 'keine Defaults'}
                      {!a.is_active ? ' · inaktiv' : ''}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => deleteActivity(a)} className="p-1">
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
                color: COLOR_OPTIONS[0],
                default_duration_min: null,
                default_location: '',
                default_notes: '',
                is_active: true,
              })
            }
            activeOpacity={0.8}
            className="items-center rounded-2xl bg-success px-4 py-4"
          >
            <Text className="text-body font-semibold text-bg">Neue Aktivität</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      <ActivityEditorModal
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

function ActivityEditorModal({
  draft,
  onClose,
  onSaved,
}: {
  draft: Partial<ExternalActivityType> | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [local, setLocal] = useState<Partial<ExternalActivityType> | null>(null);
  const [slots, setSlots] = useState<WeeklySlot[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLocal(draft);
    setSlots([]);
    if (draft?.id) {
      loadWeeklySlots('external_activity', draft.id).then(setSlots);
    }
  }, [draft]);

  const visible = !!draft;
  if (!local) return <Modal visible={false} transparent><View /></Modal>;

  function patch<K extends keyof ExternalActivityType>(key: K, value: ExternalActivityType[K]) {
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
      color: local.color ?? colors.activityDefault,
      default_duration_min: local.default_duration_min ?? null,
      default_location: local.default_location?.trim() || null,
      default_notes: local.default_notes?.trim() || null,
      is_active: local.is_active ?? true,
    };
    let activityId = local.id;
    if (activityId) {
      const { error } = await supabase
        .from('external_activity_types')
        .update(payload)
        .eq('id', activityId);
      if (error) {
        setSaving(false);
        Alert.alert('Fehler', error.message);
        return;
      }
    } else {
      const { data, error } = await supabase
        .from('external_activity_types')
        .insert(payload)
        .select('id')
        .single();
      if (error || !data) {
        setSaving(false);
        Alert.alert('Fehler', error?.message ?? 'Konnte nicht anlegen');
        return;
      }
      activityId = data.id;
    }

    const { error: schedErr } = await syncWeeklySchedule('external_activity', activityId!, slots);
    if (schedErr) {
      setSaving(false);
      Alert.alert('Fehler', schedErr);
      return;
    }
    const { error: regenErr } = await regenerateFutureEvents('external_activity', activityId!);
    setSaving(false);
    if (regenErr) {
      Alert.alert('Hinweis', `Gespeichert, aber Events-Neugenerierung meldete: ${regenErr}`);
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

        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
          <Text className="mb-1 text-small text-text-secondary">Name</Text>
          <TextInput
            value={local.name ?? ''}
            onChangeText={(v) => patch('name', v)}
            placeholder="z.B. Volleyball"
            placeholderTextColor={colors.textTertiary}
            className="mb-4 rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
          />

          <Text className="mb-2 text-small text-text-secondary">Farbe</Text>
          <View className="mb-4 flex-row gap-3">
            {COLOR_OPTIONS.map((c) => (
              <TouchableOpacity
                key={c}
                onPress={() => patch('color', c)}
                activeOpacity={0.7}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  backgroundColor: c,
                  borderWidth: local.color === c ? 3 : 0,
                  borderColor: colors.text,
                }}
              />
            ))}
          </View>

          <Text className="mb-1 text-small text-text-secondary">Default-Dauer (min)</Text>
          <TextInput
            value={local.default_duration_min?.toString() ?? ''}
            onChangeText={(v) => patch('default_duration_min', v ? Number(v) : null)}
            keyboardType="numeric"
            placeholder="z.B. 90"
            placeholderTextColor={colors.textTertiary}
            className="mb-4 rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
          />

          <Text className="mb-1 text-small text-text-secondary">Default-Ort</Text>
          <TextInput
            value={local.default_location ?? ''}
            onChangeText={(v) => patch('default_location', v)}
            placeholder="z.B. Volleyballhalle"
            placeholderTextColor={colors.textTertiary}
            className="mb-4 rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
          />

          <Text className="mb-1 text-small text-text-secondary">Notiz-Template</Text>
          <TextInput
            value={local.default_notes ?? ''}
            onChangeText={(v) => patch('default_notes', v)}
            multiline
            placeholderTextColor={colors.textTertiary}
            className="mb-4 min-h-[60px] rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
          />

          <View className="mb-4 flex-row items-center justify-between rounded-xl border-[0.5px] border-border bg-surface px-3 py-3">
            <Text className="text-body text-text">Aktiv</Text>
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

          <Text className="mb-2 text-heading font-semibold text-text">Wochenplan</Text>
          <Text className="mb-3 text-caption text-text-tertiary">
            An welchen Tagen findet diese Aktivität fest statt?
          </Text>
          <WeekScheduleEditor slots={slots} onChange={setSlots} />
        </ScrollView>
      </View>
    </Modal>
  );
}
