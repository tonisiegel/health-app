import { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import type { Supplement, SupplementLog } from '@/lib/types';
import { colors } from '@/constants/colors';
import { isoDateBerlin } from '@/lib/date-utils';

interface Props {
  supplements: Supplement[];
  logsToday: SupplementLog[];
  onReload: () => void;
  // Optimistic-Update: log dazu / entfernen ohne neuen Server-Roundtrip
  onLocalToggle: (supplementId: string, optimisticLog: SupplementLog | null) => void;
}

export function SupplementsCard({ supplements, logsToday, onReload, onLocalToggle }: Props) {
  const [busyMaster, setBusyMaster] = useState(false);
  const [doseTarget, setDoseTarget] = useState<Supplement | null>(null);

  const takenIds = new Set(logsToday.map((l) => l.supplement_id));
  const allTaken = supplements.length > 0 && supplements.every((s) => takenIds.has(s.id));

  async function toggleOne(supp: Supplement) {
    const existing = logsToday.find((l) => l.supplement_id === supp.id);
    if (existing) {
      onLocalToggle(supp.id, null);
      const { error } = await supabase.from('supplement_logs').delete().eq('id', existing.id);
      if (error) {
        Alert.alert('Fehler', error.message);
        onReload();
      }
    } else {
      const optimistic: SupplementLog = {
        id: `temp-${Date.now()}`,
        supplement_id: supp.id,
        logged_date: isoDateBerlin(),
        dose_taken: supp.default_dose ?? null,
        taken_at: new Date().toISOString(),
        notes: null,
        created_at: new Date().toISOString(),
      };
      onLocalToggle(supp.id, optimistic);
      const { data, error } = await supabase
        .from('supplement_logs')
        .insert({
          supplement_id: supp.id,
          logged_date: isoDateBerlin(),
          dose_taken: supp.default_dose ?? null,
          taken_at: new Date().toISOString(),
        })
        .select()
        .single();
      if (error) {
        Alert.alert('Fehler', error.message);
        onReload();
      } else if (data) {
        onLocalToggle(supp.id, data as SupplementLog);
      }
    }
  }

  async function toggleAll() {
    if (busyMaster) return;
    setBusyMaster(true);
    if (allTaken) {
      // Alle Logs von heute löschen
      for (const log of logsToday) {
        onLocalToggle(log.supplement_id, null);
      }
      const { error } = await supabase
        .from('supplement_logs')
        .delete()
        .eq('logged_date', isoDateBerlin());
      if (error) {
        Alert.alert('Fehler', error.message);
        onReload();
      }
    } else {
      // Für alle nicht-getrackten ein Log anlegen
      const missing = supplements.filter((s) => !takenIds.has(s.id));
      const rows = missing.map((s) => ({
        supplement_id: s.id,
        logged_date: isoDateBerlin(),
        dose_taken: s.default_dose ?? null,
        taken_at: new Date().toISOString(),
      }));
      // Optimistic: lokal alle als genommen markieren
      for (const s of missing) {
        const optimistic: SupplementLog = {
          id: `temp-${Date.now()}-${s.id}`,
          supplement_id: s.id,
          logged_date: isoDateBerlin(),
          dose_taken: s.default_dose ?? null,
          taken_at: new Date().toISOString(),
          notes: null,
          created_at: new Date().toISOString(),
        };
        onLocalToggle(s.id, optimistic);
      }
      const { error } = await supabase.from('supplement_logs').insert(rows);
      if (error) {
        Alert.alert('Fehler', error.message);
        onReload();
      } else {
        onReload();
      }
    }
    setBusyMaster(false);
  }

  return (
    <View className="mb-5 rounded-2xl border-[0.5px] border-border bg-surface p-4">
      <View className="mb-3 flex-row items-center justify-between">
        <Text className="text-small text-text-secondary">Supplements</Text>
        <TouchableOpacity
          onPress={toggleAll}
          disabled={busyMaster || supplements.length === 0}
          activeOpacity={0.7}
          className="flex-row items-center gap-1 rounded-full bg-surface-elevated px-3 py-1.5"
        >
          {busyMaster ? (
            <ActivityIndicator size="small" color={colors.text} />
          ) : (
            <Text className="text-caption text-text">
              {allTaken ? 'Alle entfernen' : 'Alle abhaken'}
            </Text>
          )}
        </TouchableOpacity>
      </View>

      {supplements.length === 0 ? (
        <Text className="rounded-xl border-[0.5px] border-border bg-surface-elevated px-3 py-2 text-small text-text-tertiary">
          Noch keine Supplements konfiguriert.
        </Text>
      ) : (
        <View className="gap-2">
          {supplements.map((s) => {
            const taken = takenIds.has(s.id);
            return (
              <TouchableOpacity
                key={s.id}
                onPress={() => toggleOne(s)}
                onLongPress={() => setDoseTarget(s)}
                delayLongPress={350}
                activeOpacity={0.7}
                className={`flex-row items-center rounded-xl border-[0.5px] px-3 py-2.5 ${taken ? 'border-success/40 bg-success/10' : 'border-border bg-surface-elevated'}`}
              >
                <View className="flex-1">
                  <Text className="text-body text-text">{s.name}</Text>
                  {s.default_dose || s.default_timing ? (
                    <Text className="text-caption text-text-tertiary">
                      {[s.default_dose, s.default_timing].filter(Boolean).join(' · ')}
                    </Text>
                  ) : null}
                </View>
                <View
                  className={`h-7 w-7 items-center justify-center rounded-full ${taken ? 'bg-success' : 'border-[1.5px] border-border'}`}
                >
                  {taken ? <Ionicons name="checkmark" size={16} color={colors.bg} /> : null}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      <CustomDoseModal
        supplement={doseTarget}
        logToday={
          doseTarget ? logsToday.find((l) => l.supplement_id === doseTarget.id) ?? null : null
        }
        onClose={() => setDoseTarget(null)}
        onSaved={() => {
          setDoseTarget(null);
          onReload();
        }}
      />
    </View>
  );
}

function CustomDoseModal({
  supplement,
  logToday,
  onClose,
  onSaved,
}: {
  supplement: Supplement | null;
  logToday: SupplementLog | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [dose, setDose] = useState('');
  const [saving, setSaving] = useState(false);
  const visible = !!supplement;

  if (visible && dose === '') {
    setDose(logToday?.dose_taken ?? supplement?.default_dose ?? '');
  }

  async function save() {
    if (!supplement) return;
    setSaving(true);
    const today = isoDateBerlin();
    if (logToday) {
      const { error } = await supabase
        .from('supplement_logs')
        .update({ dose_taken: dose.trim() || null })
        .eq('id', logToday.id);
      setSaving(false);
      if (error) {
        Alert.alert('Fehler', error.message);
        return;
      }
    } else {
      const { error } = await supabase.from('supplement_logs').insert({
        supplement_id: supplement.id,
        logged_date: today,
        dose_taken: dose.trim() || null,
        taken_at: new Date().toISOString(),
      });
      setSaving(false);
      if (error) {
        Alert.alert('Fehler', error.message);
        return;
      }
    }
    setDose('');
    onSaved();
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/60">
        <View className="rounded-t-3xl bg-surface-elevated p-5 pb-8">
          <View className="mb-4 flex-row items-center justify-between">
            <View className="flex-1 pr-3">
              <Text className="text-heading font-semibold text-text">Dosis ändern</Text>
              <Text className="text-small text-text-tertiary">{supplement?.name}</Text>
            </View>
            <TouchableOpacity onPress={onClose} disabled={saving}>
              <Ionicons name="close" size={26} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <Text className="mb-1 text-small text-text-secondary">Dosis</Text>
          <TextInput
            value={dose}
            onChangeText={setDose}
            placeholder={supplement?.default_dose ?? 'z.B. 400 mg'}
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
