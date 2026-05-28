import { useState } from 'react';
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
import type { StepsLog } from '@/lib/types';
import { colors } from '@/constants/colors';
import { isoDateBerlin } from '@/lib/date-utils';

interface Props {
  today: StepsLog | null;
  goal: number;
  onSaved: () => void;
}

export function StepsCard({ today, goal, onSaved }: Props) {
  const [open, setOpen] = useState(false);
  const steps = today?.steps ?? 0;
  const pct = goal > 0 ? Math.min(1, steps / goal) : 0;

  return (
    <View className="mb-5 rounded-2xl border-[0.5px] border-border bg-surface p-4">
      <Text className="text-small text-text-secondary">Schritte</Text>
      <Text className="mt-1 text-heading-lg font-semibold text-text">
        {steps} / {goal}
      </Text>
      <View className="mt-2 h-2 overflow-hidden rounded-full bg-surface-elevated">
        <View style={{ height: '100%', width: `${pct * 100}%`, backgroundColor: colors.steps }} />
      </View>
      <Text className="mt-2 text-caption text-text-tertiary">
        Trag abends deine Schritte vom Wearable ein.
      </Text>
      <TouchableOpacity
        onPress={() => setOpen(true)}
        activeOpacity={0.7}
        className="mt-3 items-center rounded-xl border-[0.5px] border-border bg-surface-elevated px-3 py-2"
      >
        <Text className="text-small text-text">Schritte eintragen</Text>
      </TouchableOpacity>

      <StepsEntryModal
        visible={open}
        defaultValue={today?.steps ?? null}
        onClose={() => setOpen(false)}
        onSaved={() => {
          setOpen(false);
          onSaved();
        }}
      />
    </View>
  );
}

function StepsEntryModal({
  visible,
  defaultValue,
  onClose,
  onSaved,
}: {
  visible: boolean;
  defaultValue: number | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [value, setValue] = useState(defaultValue?.toString() ?? '');
  const [saving, setSaving] = useState(false);

  if (visible && defaultValue != null && value === '') {
    setValue(defaultValue.toString());
  }

  async function save() {
    const num = Math.max(0, Math.round(Number(value) || 0));
    setSaving(true);
    const { error } = await supabase.from('steps_logs').upsert(
      {
        logged_date: isoDateBerlin(),
        steps: num,
        source: 'manual',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'logged_date' },
    );
    setSaving(false);
    if (error) {
      Alert.alert('Fehler', error.message);
      return;
    }
    onSaved();
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/60">
        <View className="rounded-t-3xl bg-surface-elevated p-5 pb-8">
          <View className="mb-4 flex-row items-center justify-between">
            <Text className="text-heading font-semibold text-text">Schritte heute</Text>
            <TouchableOpacity onPress={onClose} disabled={saving}>
              <Ionicons name="close" size={26} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <TextInput
            value={value}
            onChangeText={setValue}
            keyboardType="numeric"
            placeholder="z.B. 8423"
            placeholderTextColor={colors.textTertiary}
            className="mb-4 rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
            autoFocus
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
        </View>
      </View>
    </Modal>
  );
}
