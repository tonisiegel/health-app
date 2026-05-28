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
import { colors } from '@/constants/colors';
import { isoDateBerlin } from '@/lib/date-utils';

interface Props {
  amountMl: number;
  goalMl: number;
  onChange: (newAmount: number) => void;
  onError: () => void;
}

export function WaterCard({ amountMl, goalMl, onChange, onError }: Props) {
  const [editing, setEditing] = useState(false);
  const pct = goalMl > 0 ? Math.min(1, amountMl / goalMl) : 0;

  async function add(delta: number) {
    const next = Math.max(0, amountMl + delta);
    onChange(next);
    const { error } = await supabase.from('water_logs').upsert(
      { logged_date: isoDateBerlin(), amount_ml: next, updated_at: new Date().toISOString() },
      { onConflict: 'logged_date' },
    );
    if (error) {
      Alert.alert('Fehler', error.message);
      onError();
    }
  }

  return (
    <View className="mb-5 rounded-2xl border-[0.5px] border-border bg-surface p-4">
      <View className="mb-2 flex-row items-center justify-between">
        <Text className="text-small text-text-secondary">Wasser</Text>
      </View>
      <TouchableOpacity activeOpacity={0.7} onPress={() => setEditing(true)}>
        <Text className="text-heading-lg font-semibold text-text">
          {amountMl} / {goalMl} ml
        </Text>
      </TouchableOpacity>

      <View className="mt-2 h-2 overflow-hidden rounded-full bg-surface-elevated">
        <View
          style={{
            height: '100%',
            width: `${pct * 100}%`,
            backgroundColor: colors.water,
          }}
        />
      </View>

      <View className="mt-3 flex-row gap-2">
        <QuickButton label="+250" onPress={() => add(250)} />
        <QuickButton label="+500" onPress={() => add(500)} />
        <QuickButton label="+750" onPress={() => add(750)} />
      </View>

      <WaterEditModal
        visible={editing}
        currentMl={amountMl}
        onClose={() => setEditing(false)}
        onSaved={(newAmount) => {
          setEditing(false);
          onChange(newAmount);
        }}
        onError={onError}
      />
    </View>
  );
}

function QuickButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      className="flex-1 items-center rounded-xl border-[0.5px] border-border bg-surface-elevated px-2 py-2"
    >
      <Text className="text-body text-text">{label}</Text>
    </TouchableOpacity>
  );
}

function WaterEditModal({
  visible,
  currentMl,
  onClose,
  onSaved,
  onError,
}: {
  visible: boolean;
  currentMl: number;
  onClose: () => void;
  onSaved: (newAmount: number) => void;
  onError: () => void;
}) {
  const [value, setValue] = useState(currentMl.toString());
  const [saving, setSaving] = useState(false);

  if (visible && value === '0' && currentMl > 0) {
    setValue(currentMl.toString());
  }

  async function save() {
    const num = Math.max(0, Math.round(Number(value) || 0));
    setSaving(true);
    const { error } = await supabase.from('water_logs').upsert(
      { logged_date: isoDateBerlin(), amount_ml: num, updated_at: new Date().toISOString() },
      { onConflict: 'logged_date' },
    );
    setSaving(false);
    if (error) {
      Alert.alert('Fehler', error.message);
      onError();
      return;
    }
    onSaved(num);
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/60">
        <View className="rounded-t-3xl bg-surface-elevated p-5 pb-8">
          <View className="mb-4 flex-row items-center justify-between">
            <Text className="text-heading font-semibold text-text">Wasser-Tagesmenge</Text>
            <TouchableOpacity onPress={onClose} disabled={saving}>
              <Ionicons name="close" size={26} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <Text className="mb-1 text-small text-text-secondary">ml</Text>
          <TextInput
            value={value}
            onChangeText={setValue}
            keyboardType="numeric"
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
              <Text className="text-body font-semibold text-bg">Übernehmen</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}
