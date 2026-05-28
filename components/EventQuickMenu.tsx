import { useState } from 'react';
import { Modal, View, Text, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import type { AppEvent } from '@/lib/types';
import { colors } from '@/constants/colors';
import { isoDateBerlin, todayBerlin } from '@/lib/date-utils';
import { DayPicker } from './DayPicker';

interface Props {
  visible: boolean;
  // Minimal-Info reicht; Refs (workout_id/external_activity_id) lädt das Menu beim
  // Verschieben selbst, damit auch Aufrufer mit View-Daten (ohne FK-Felder) funktionieren.
  event: Pick<AppEvent, 'id' | 'event_type' | 'scheduled_time'>;
  onClose: () => void;
  // Wird gerufen nach erfolgreicher Aktion (z.B. Reload des Aufrufers)
  onDone: () => void;
}

type Mode = 'menu' | 'pick_day';

export function EventQuickMenu({ visible, event, onClose, onDone }: Props) {
  const [mode, setMode] = useState<Mode>('menu');
  const [targetDate, setTargetDate] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function reset() {
    setMode('menu');
    setTargetDate(null);
    setBusy(false);
  }

  function handleClose() {
    if (busy) return;
    reset();
    onClose();
  }

  async function handleSkipToday() {
    setBusy(true);
    const { error } = await supabase
      .from('events')
      .update({ status: 'skipped' })
      .eq('id', event.id);
    setBusy(false);
    if (error) {
      Alert.alert('Fehler', error.message);
      return;
    }
    reset();
    onDone();
  }

  async function handleCompleteWithoutTracking() {
    setBusy(true);
    const { error } = await supabase
      .from('events')
      .update({ status: 'completed', completed_at: new Date().toISOString() })
      .eq('id', event.id);
    setBusy(false);
    if (error) {
      Alert.alert('Fehler', error.message);
      return;
    }
    reset();
    onDone();
  }

  async function handleMove() {
    if (!targetDate) return;
    setBusy(true);

    // FKs vom Quell-Event laden — der Aufrufer kennt sie evtl. nicht
    // (z.B. wenn der Trigger aus einer View kam).
    const { data: src, error: eSrc } = await supabase
      .from('events')
      .select('workout_id, external_activity_id')
      .eq('id', event.id)
      .single();
    if (eSrc || !src) {
      setBusy(false);
      Alert.alert('Fehler', eSrc?.message ?? 'Quell-Event nicht gefunden');
      return;
    }

    // 1. Altes Event auf moved_out + moved_to_date
    const { error: e1 } = await supabase
      .from('events')
      .update({ status: 'moved_out', moved_to_date: targetDate })
      .eq('id', event.id);
    if (e1) {
      setBusy(false);
      Alert.alert('Fehler', e1.message);
      return;
    }

    // 2. Neues Event am Zieldatum anlegen
    const isToday = targetDate === isoDateBerlin(todayBerlin());
    const { error: e2 } = await supabase.from('events').insert({
      event_type: event.event_type,
      workout_id: src.workout_id,
      external_activity_id: src.external_activity_id,
      scheduled_date: targetDate,
      scheduled_time: event.scheduled_time,
      status: isToday ? 'moved_in' : 'planned',
      carried_over_from: event.id,
    });
    setBusy(false);
    if (e2) {
      Alert.alert('Fehler', e2.message);
      return;
    }
    reset();
    onDone();
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={handleClose}>
      <View className="flex-1 justify-end bg-black/60">
        <View className="rounded-t-3xl bg-surface-elevated p-5 pb-8">
          <View className="mb-4 flex-row items-center justify-between">
            <Text className="text-heading font-semibold text-text">
              {mode === 'menu' ? 'Ereignis' : 'Auf welchen Tag?'}
            </Text>
            <TouchableOpacity onPress={handleClose} disabled={busy}>
              <Ionicons name="close" size={26} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {mode === 'menu' ? (
            <View className="gap-2">
              <Action
                icon="calendar-outline"
                label="Auf anderen Tag verschieben"
                onPress={() => setMode('pick_day')}
                disabled={busy}
              />
              <Action
                icon="checkmark-done-outline"
                label="Abschließen ohne Tracking"
                onPress={handleCompleteWithoutTracking}
                disabled={busy}
                accent={colors.success}
              />
              <Action
                icon="close-circle-outline"
                label="Heute auslassen"
                onPress={handleSkipToday}
                disabled={busy}
                accent={colors.danger}
              />
              {busy ? (
                <View className="mt-2 items-center">
                  <ActivityIndicator color={colors.text} />
                </View>
              ) : null}
            </View>
          ) : (
            <View>
              <DayPicker
                rangeDays={14}
                startTomorrow
                selectedDate={targetDate}
                onSelect={setTargetDate}
              />
              <View className="mt-5 flex-row gap-3">
                <TouchableOpacity
                  onPress={() => setMode('menu')}
                  disabled={busy}
                  className="flex-1 items-center rounded-2xl border-[0.5px] border-border bg-surface px-4 py-3"
                >
                  <Text className="text-body text-text">Zurück</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleMove}
                  disabled={busy || !targetDate}
                  className={`flex-1 items-center rounded-2xl px-4 py-3 ${!targetDate || busy ? 'bg-surface' : 'bg-success'}`}
                >
                  {busy ? (
                    <ActivityIndicator color={colors.bg} />
                  ) : (
                    <Text
                      className={`text-body font-semibold ${!targetDate ? 'text-text-tertiary' : 'text-bg'}`}
                    >
                      Verschieben
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

interface ActionProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  accent?: string;
}

function Action({ icon, label, onPress, disabled, accent }: ActionProps) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.7}
      className={`flex-row items-center gap-3 rounded-xl border-[0.5px] border-border bg-surface px-4 py-3 ${disabled ? 'opacity-60' : ''}`}
    >
      <Ionicons name={icon} size={22} color={accent ?? colors.text} />
      <Text className="text-body text-text">{label}</Text>
    </TouchableOpacity>
  );
}
