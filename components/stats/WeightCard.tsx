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
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { supabase } from '@/lib/supabase';
import type { WeightLog, WeightTimeOfDay } from '@/lib/types';
import { colors } from '@/constants/colors';
import { isoDateBerlin, parseDbDate } from '@/lib/date-utils';

interface Props {
  latest: WeightLog | null;
  onSaved: () => void;
}

export function WeightCard({ latest, onSaved }: Props) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [timeOfDay, setTimeOfDay] = useState<WeightTimeOfDay>(
    (latest?.time_of_day as WeightTimeOfDay) ?? 'morning',
  );

  async function step(delta: number) {
    if (busy) return;
    const base = latest?.weight_kg ? Number(latest.weight_kg) : null;
    if (base == null) {
      setEditing(true);
      return;
    }
    setBusy(true);
    const next = Math.round((base + delta) * 10) / 10;
    const { error } = await supabase.from('weight_logs').upsert(
      {
        logged_date: isoDateBerlin(),
        time_of_day: timeOfDay,
        weight_kg: next,
      },
      { onConflict: 'logged_date,time_of_day' },
    );
    setBusy(false);
    if (error) {
      Alert.alert('Fehler', error.message);
      return;
    }
    onSaved();
  }

  return (
    <View className="mb-5 rounded-2xl border-[0.5px] border-border bg-surface p-4">
      <View className="mb-2 flex-row items-center justify-between">
        <Text className="text-small text-text-secondary">Gewicht</Text>
        <View className="flex-row gap-1">
          <SmallChip
            label="morgens"
            active={timeOfDay === 'morning'}
            onPress={() => setTimeOfDay('morning')}
          />
          <SmallChip
            label="abends"
            active={timeOfDay === 'evening'}
            onPress={() => setTimeOfDay('evening')}
          />
        </View>
      </View>

      <TouchableOpacity activeOpacity={0.7} onPress={() => setEditing(true)}>
        <Text className="text-heading-lg font-semibold text-text">
          {latest?.weight_kg ? `${Number(latest.weight_kg).toFixed(1)} kg` : '–'}
        </Text>
        {latest ? (
          <Text className="mt-0.5 text-caption text-text-tertiary">
            {format(parseDbDate(latest.logged_date), 'd. MMM', { locale: de })}
            {latest.time_of_day === 'morning'
              ? ' · morgens'
              : latest.time_of_day === 'evening'
                ? ' · abends'
                : ''}
          </Text>
        ) : null}
      </TouchableOpacity>

      <View className="mt-3 flex-row gap-2">
        <StepButton label="−0,1" onPress={() => step(-0.1)} busy={busy} />
        <StepButton label="−0,5" onPress={() => step(-0.5)} busy={busy} />
        <StepButton label="+0,5" onPress={() => step(0.5)} busy={busy} />
        <StepButton label="+0,1" onPress={() => step(0.1)} busy={busy} />
      </View>

      <WeightEntryModal
        visible={editing}
        timeOfDay={timeOfDay}
        defaultValue={latest?.weight_kg ?? null}
        onClose={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          onSaved();
        }}
      />
    </View>
  );
}

function StepButton({ label, onPress, busy }: { label: string; onPress: () => void; busy: boolean }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      disabled={busy}
      className="flex-1 items-center rounded-xl border-[0.5px] border-border bg-surface-elevated px-2 py-2"
    >
      <Text className="text-body text-text">{label}</Text>
    </TouchableOpacity>
  );
}

function SmallChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      className={`rounded-full px-2.5 py-1 ${active ? 'bg-success/20' : 'bg-surface-elevated'}`}
    >
      <Text className={`text-caption ${active ? 'text-success' : 'text-text-tertiary'}`}>{label}</Text>
    </TouchableOpacity>
  );
}

function WeightEntryModal({
  visible,
  timeOfDay,
  defaultValue,
  onClose,
  onSaved,
}: {
  visible: boolean;
  timeOfDay: WeightTimeOfDay;
  defaultValue: number | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [value, setValue] = useState(defaultValue?.toString() ?? '');
  const [saving, setSaving] = useState(false);

  // Beim Öffnen: aktuellen Wert übernehmen
  if (visible && defaultValue != null && value === '') {
    setValue(defaultValue.toString());
  }

  async function save() {
    const num = Number(value.replace(',', '.'));
    if (!Number.isFinite(num) || num <= 0) {
      Alert.alert('Hinweis', 'Bitte gültigen Wert eintragen.');
      return;
    }
    setSaving(true);
    const { error } = await supabase.from('weight_logs').upsert(
      {
        logged_date: isoDateBerlin(),
        time_of_day: timeOfDay,
        weight_kg: Math.round(num * 10) / 10,
      },
      { onConflict: 'logged_date,time_of_day' },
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
            <Text className="text-heading font-semibold text-text">
              Gewicht ({timeOfDay === 'morning' ? 'morgens' : 'abends'})
            </Text>
            <TouchableOpacity onPress={onClose} disabled={saving}>
              <Ionicons name="close" size={26} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <Text className="mb-1 text-small text-text-secondary">kg</Text>
          <TextInput
            value={value}
            onChangeText={setValue}
            keyboardType="decimal-pad"
            placeholder="82,5"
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
              <Text className="text-body font-semibold text-bg">Eintragen</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}
