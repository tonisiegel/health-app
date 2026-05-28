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
import { format, subDays } from 'date-fns';
import { de } from 'date-fns/locale';
import { supabase } from '@/lib/supabase';
import type { SleepLog } from '@/lib/types';
import { colors } from '@/constants/colors';
import { isoDateBerlin, parseDbDate, todayBerlin } from '@/lib/date-utils';

interface Props {
  latest: SleepLog | null;
  todayEntryMissing: boolean;
  onSaved: () => void;
}

export function SleepCard({ latest, todayEntryMissing, onSaved }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <View className="mb-5 rounded-2xl border-[0.5px] border-border bg-surface p-4">
      <View className="flex-row items-center justify-between">
        <View className="flex-1 pr-3">
          <Text className="text-small text-text-secondary">Schlaf</Text>
          {latest ? (
            <Text className="mt-1 text-heading-lg font-semibold text-text">
              {formatHours(latest.duration_min)} h
            </Text>
          ) : (
            <Text className="mt-1 text-heading-lg font-semibold text-text">–</Text>
          )}
          {latest ? (
            <Text className="mt-0.5 text-caption text-text-tertiary">
              {format(parseDbDate(latest.sleep_date), 'EEE d. MMM', { locale: de })}
              {latest.bedtime && latest.wake_time
                ? ` · ${latest.bedtime.slice(0, 5)} – ${latest.wake_time.slice(0, 5)}`
                : ''}
            </Text>
          ) : null}
        </View>
        <Stars quality={latest?.quality ?? null} />
      </View>

      {todayEntryMissing ? (
        <View className="mt-3 rounded-xl border-[0.5px] border-warning/40 bg-warning/10 px-3 py-2">
          <Text className="text-caption text-warning">
            Schlaf für gestern Nacht noch nicht eingetragen
          </Text>
        </View>
      ) : null}

      <TouchableOpacity
        onPress={() => setOpen(true)}
        activeOpacity={0.7}
        className="mt-3 items-center rounded-xl border-[0.5px] border-border bg-surface-elevated px-3 py-2"
      >
        <Text className="text-small text-text">Schlaf eintragen</Text>
      </TouchableOpacity>

      <SleepEntryModal
        visible={open}
        onClose={() => setOpen(false)}
        onSaved={() => {
          setOpen(false);
          onSaved();
        }}
      />
    </View>
  );
}

function Stars({ quality }: { quality: number | null }) {
  if (quality == null) return null;
  return (
    <View className="flex-row gap-0.5">
      {Array.from({ length: 5 }, (_, i) => i + 1).map((n) => (
        <Ionicons
          key={n}
          name={n <= quality ? 'star' : 'star-outline'}
          size={16}
          color={n <= quality ? colors.warning : colors.textTertiary}
        />
      ))}
    </View>
  );
}

function SleepEntryModal({
  visible,
  onClose,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  // Standardfall: User trägt heute morgen den Schlaf der letzten Nacht ein.
  // sleep_date entspricht dem Bettzeit-Datum, also gestern.
  const [forNightOf, setForNightOf] = useState<'lastNight' | 'tonight'>('lastNight');
  const [bedtime, setBedtime] = useState('23:00');
  const [wakeTime, setWakeTime] = useState('07:00');
  const [quality, setQuality] = useState<number>(0);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const sleepDate =
    forNightOf === 'lastNight'
      ? isoDateBerlin(subDays(todayBerlin(), 1))
      : isoDateBerlin();
  const duration = minutesBetween(bedtime, wakeTime);

  async function save() {
    setSaving(true);
    const { error } = await supabase.from('sleep_logs').upsert(
      {
        sleep_date: sleepDate,
        bedtime: bedtime || null,
        wake_time: wakeTime || null,
        duration_min: duration,
        quality: quality > 0 ? quality : null,
        notes: notes.trim() || null,
      },
      { onConflict: 'sleep_date' },
    );
    setSaving(false);
    if (error) {
      Alert.alert('Fehler', error.message);
      return;
    }
    setQuality(0);
    setNotes('');
    onSaved();
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/60">
        <View className="rounded-t-3xl bg-surface-elevated p-5 pb-8">
          <View className="mb-4 flex-row items-center justify-between">
            <Text className="text-heading font-semibold text-text">Schlaf eintragen</Text>
            <TouchableOpacity onPress={onClose} disabled={saving}>
              <Ionicons name="close" size={26} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <View className="mb-4 flex-row gap-2">
            <ToggleChip
              label="Letzte Nacht"
              active={forNightOf === 'lastNight'}
              onPress={() => setForNightOf('lastNight')}
            />
            <ToggleChip
              label="Heute Nacht"
              active={forNightOf === 'tonight'}
              onPress={() => setForNightOf('tonight')}
            />
          </View>

          <View className="flex-row gap-3">
            <Field label="Bettzeit" value={bedtime} onChange={setBedtime} placeholder="23:00" />
            <Field label="Aufstehen" value={wakeTime} onChange={setWakeTime} placeholder="07:00" />
          </View>

          <View className="mt-3 rounded-xl border-[0.5px] border-border bg-surface px-3 py-2">
            <Text className="text-small text-text-secondary">Dauer</Text>
            <Text className="mt-0.5 text-body font-semibold text-text">
              {duration != null ? `${formatHours(duration)} h` : '–'}
            </Text>
          </View>

          <Text className="mb-2 mt-4 text-small text-text-secondary">Qualität</Text>
          <View className="flex-row gap-2">
            {Array.from({ length: 5 }, (_, i) => i + 1).map((n) => (
              <TouchableOpacity
                key={n}
                onPress={() => setQuality((prev) => (prev === n ? 0 : n))}
                className="p-1"
              >
                <Ionicons
                  name={n <= quality ? 'star' : 'star-outline'}
                  size={28}
                  color={n <= quality ? colors.warning : colors.textTertiary}
                />
              </TouchableOpacity>
            ))}
          </View>

          <Text className="mb-1 mt-4 text-small text-text-secondary">Notiz</Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            multiline
            placeholderTextColor={colors.textTertiary}
            className="mb-4 min-h-[60px] rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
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

function ToggleChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      className={`rounded-full px-4 py-2 ${active ? 'bg-success' : 'border-[0.5px] border-border bg-surface'}`}
    >
      <Text className={`text-small ${active ? 'font-semibold text-bg' : 'text-text'}`}>{label}</Text>
    </TouchableOpacity>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <View className="flex-1">
      <Text className="mb-1 text-small text-text-secondary">{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.textTertiary}
        className="rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
      />
    </View>
  );
}

function minutesBetween(bed: string, wake: string): number | null {
  const b = parseHM(bed);
  const w = parseHM(wake);
  if (b == null || w == null) return null;
  let diff = w - b;
  if (diff <= 0) diff += 24 * 60;
  return diff;
}

function parseHM(s: string): number | null {
  const m = s.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

function formatHours(min: number | null | undefined): string {
  if (min == null) return '–';
  return (min / 60).toFixed(1);
}
