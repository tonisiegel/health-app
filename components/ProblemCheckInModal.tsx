import { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import type { Problem, Symptom, CheckInType } from '@/lib/types';
import { colors } from '@/constants/colors';

interface Props {
  visible: boolean;
  problem: Pick<Problem, 'id' | 'name'> | null;
  checkInType: CheckInType;
  onClose: () => void;
  onSaved: () => void;
}

type Draft = Record<string, { value_numeric: number | null; value_bool: boolean | null }>;

export function ProblemCheckInModal({ visible, problem, checkInType, onClose, onSaved }: Props) {
  const [symptoms, setSymptoms] = useState<Symptom[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<Draft>({});
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible || !problem) return;
    setComment('');
    setDraft({});
    setLoading(true);
    supabase
      .from('symptoms')
      .select('*')
      .eq('problem_id', problem.id)
      .eq('is_active', true)
      .order('sort_order')
      .then(({ data, error }) => {
        if (error) {
          console.warn(error);
          Alert.alert('Fehler', error.message);
        }
        setSymptoms((data ?? []) as Symptom[]);
        setLoading(false);
      });
  }, [visible, problem]);

  function setValue(symptom: Symptom, value: number | boolean | null) {
    setDraft((prev) => ({
      ...prev,
      [symptom.id]:
        symptom.input_type === 'scale_0_10'
          ? { value_numeric: value as number | null, value_bool: null }
          : { value_numeric: null, value_bool: value as boolean | null },
    }));
  }

  async function save() {
    if (!problem) return;
    const entries = symptoms
      .map((s) => ({ symptom: s, draft: draft[s.id] }))
      .filter((e) => e.draft && (e.draft.value_numeric != null || e.draft.value_bool != null));

    if (entries.length === 0) {
      Alert.alert('Hinweis', 'Bitte mindestens ein Symptom eintragen.');
      return;
    }

    setSaving(true);
    const { data: session, error: e1 } = await supabase
      .from('symptom_log_sessions')
      .insert({
        problem_id: problem.id,
        check_in_type: checkInType,
        comment: comment.trim() || null,
      })
      .select('id')
      .single();
    if (e1 || !session) {
      setSaving(false);
      Alert.alert('Fehler', e1?.message ?? 'Session-Anlage fehlgeschlagen');
      return;
    }
    const rows = entries.map((e) => ({
      session_id: session.id,
      symptom_id: e.symptom.id,
      value_numeric: e.draft.value_numeric,
      value_bool: e.draft.value_bool,
    }));
    const { error: e2 } = await supabase.from('symptom_log_values').insert(rows);
    setSaving(false);
    if (e2) {
      Alert.alert('Fehler', e2.message);
      return;
    }
    onSaved();
  }

  const title = checkInType === 'scheduled' ? 'Check-in' : 'Spontan eintragen';

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/60">
        <View className="max-h-[88%] rounded-t-3xl bg-surface-elevated p-5 pb-8">
          <View className="mb-4 flex-row items-center justify-between">
            <View className="flex-1 pr-3">
              <Text className="text-heading font-semibold text-text">{title}</Text>
              {problem ? (
                <Text className="text-small text-text-tertiary">{problem.name}</Text>
              ) : null}
            </View>
            <TouchableOpacity onPress={onClose} disabled={saving}>
              <Ionicons name="close" size={26} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {loading ? (
            <ActivityIndicator color={colors.text} />
          ) : (
            <ScrollView>
              {symptoms.map((s) => (
                <View key={s.id} className="mb-4">
                  <Text className="mb-2 text-small text-text-secondary">{s.name}</Text>
                  {s.input_type === 'scale_0_10' ? (
                    <ScaleRow
                      min={s.scale_min}
                      max={s.scale_max}
                      value={draft[s.id]?.value_numeric ?? null}
                      onChange={(v) => setValue(s, v)}
                    />
                  ) : (
                    <YesNoRow
                      value={draft[s.id]?.value_bool ?? null}
                      onChange={(v) => setValue(s, v)}
                    />
                  )}
                </View>
              ))}

              <Text className="mb-2 mt-2 text-small text-text-secondary">Kommentar (optional)</Text>
              <TextInput
                value={comment}
                onChangeText={setComment}
                multiline
                placeholder="z.B. nach Training, schlechter Schlaf…"
                placeholderTextColor={colors.textTertiary}
                className="mb-4 min-h-[60px] rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
                editable={!saving}
              />

              <TouchableOpacity
                onPress={save}
                disabled={saving}
                activeOpacity={0.8}
                className={`items-center rounded-2xl px-4 py-4 ${saving ? 'bg-surface' : 'bg-success'}`}
              >
                {saving ? (
                  <ActivityIndicator color={colors.bg} />
                ) : (
                  <Text className="text-body font-semibold text-bg">Speichern</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

function ScaleRow({
  min,
  max,
  value,
  onChange,
}: {
  min: number;
  max: number;
  value: number | null;
  onChange: (v: number | null) => void;
}) {
  return (
    <View className="flex-row flex-wrap gap-1.5">
      {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => (
        <TouchableOpacity
          key={n}
          onPress={() => onChange(value === n ? null : n)}
          activeOpacity={0.7}
          className={`h-10 w-10 items-center justify-center rounded-lg border-[0.5px] ${value === n ? 'border-success bg-success/20' : 'border-border bg-surface'}`}
        >
          <Text className={`text-body ${value === n ? 'text-success' : 'text-text'}`}>{n}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

function YesNoRow({
  value,
  onChange,
}: {
  value: boolean | null;
  onChange: (v: boolean | null) => void;
}) {
  return (
    <View className="flex-row gap-2">
      <TouchableOpacity
        onPress={() => onChange(value === false ? null : false)}
        activeOpacity={0.7}
        className={`flex-1 items-center rounded-xl border-[0.5px] py-3 ${value === false ? 'border-success bg-success/20' : 'border-border bg-surface'}`}
      >
        <Text className={`text-body ${value === false ? 'font-semibold text-success' : 'text-text'}`}>
          Nein
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={() => onChange(value === true ? null : true)}
        activeOpacity={0.7}
        className={`flex-1 items-center rounded-xl border-[0.5px] py-3 ${value === true ? 'border-success bg-success/20' : 'border-border bg-surface'}`}
      >
        <Text className={`text-body ${value === true ? 'font-semibold text-success' : 'text-text'}`}>
          Ja
        </Text>
      </TouchableOpacity>
    </View>
  );
}
