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
import type { ExternalActivityType } from '@/lib/types';
import { colors } from '@/constants/colors';
import { isoDateBerlin } from '@/lib/date-utils';

interface Props {
  visible: boolean;
  onClose: () => void;
  // Reload-Callback nach erfolgreichem Anlegen
  onSaved: () => void;
}

// Modal für spontane externe Aktivität (Phase 1).
// Symptom-Eintrag spontan kommt in Phase 2.
export function AddEventModal({ visible, onClose, onSaved }: Props) {
  const [types, setTypes] = useState<ExternalActivityType[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [time, setTime] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setSelectedId(null);
    setTime(currentHHMM());
    setLoading(true);
    supabase
      .from('external_activity_types')
      .select('*')
      .eq('is_active', true)
      .order('name')
      .then(({ data, error }) => {
        if (error) {
          console.warn(error);
          Alert.alert('Fehler', error.message);
        }
        setTypes((data ?? []) as ExternalActivityType[]);
        setLoading(false);
      });
  }, [visible]);

  const selected = types.find((t) => t.id === selectedId);

  async function save() {
    if (!selected) return;
    setSaving(true);
    const normalized = normalizeTime(time);
    const { error } = await supabase.from('events').insert({
      event_type: 'external_activity',
      external_activity_id: selected.id,
      scheduled_date: isoDateBerlin(),
      scheduled_time: normalized,
      status: 'planned',
    });
    setSaving(false);
    if (error) {
      Alert.alert('Fehler', error.message);
      return;
    }
    onSaved();
    onClose();
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/60">
        <View className="rounded-t-3xl bg-surface-elevated p-5 pb-8">
          <View className="mb-4 flex-row items-center justify-between">
            <Text className="text-heading font-semibold text-text">Spontane Aktivität</Text>
            <TouchableOpacity onPress={onClose} disabled={saving}>
              <Ionicons name="close" size={26} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {loading ? (
            <ActivityIndicator color={colors.text} />
          ) : types.length === 0 ? (
            <Text className="rounded-xl border-[0.5px] border-border bg-surface px-4 py-3 text-small text-text-tertiary">
              Noch keine externen Aktivitäten konfiguriert. Lege welche in den Einstellungen an
              (kommt in Phase 5).
            </Text>
          ) : (
            <ScrollView>
              <Text className="mb-2 text-small text-text-secondary">Aktivität</Text>
              <View className="mb-4 gap-2">
                {types.map((t) => (
                  <TouchableOpacity
                    key={t.id}
                    onPress={() => setSelectedId(t.id)}
                    activeOpacity={0.7}
                    className={`flex-row items-center rounded-xl border-[0.5px] bg-surface px-4 py-3 ${selectedId === t.id ? 'border-success' : 'border-border'}`}
                  >
                    <View
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 5,
                        backgroundColor: t.color ?? colors.activityDefault,
                        marginRight: 12,
                      }}
                    />
                    <View className="flex-1">
                      <Text className="text-body text-text">{t.name}</Text>
                      {t.default_location || t.default_duration_min ? (
                        <Text className="text-caption text-text-tertiary">
                          {[t.default_location, t.default_duration_min ? `${t.default_duration_min} min` : null]
                            .filter(Boolean)
                            .join(' · ')}
                        </Text>
                      ) : null}
                    </View>
                  </TouchableOpacity>
                ))}
              </View>

              {selected ? (
                <>
                  <Text className="mb-2 text-small text-text-secondary">Uhrzeit (HH:MM)</Text>
                  <TextInput
                    value={time}
                    onChangeText={setTime}
                    placeholder="18:00"
                    placeholderTextColor={colors.textTertiary}
                    className="mb-4 rounded-xl border-[0.5px] border-border bg-surface px-4 py-3 text-body text-text"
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
                      <Text className="text-body font-semibold text-bg">Eintragen</Text>
                    )}
                  </TouchableOpacity>
                </>
              ) : null}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

function currentHHMM(): string {
  const d = new Date();
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

function normalizeTime(value: string): string | null {
  const m = value.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}
