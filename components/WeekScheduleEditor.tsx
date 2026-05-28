import { View, Text, TextInput, TouchableOpacity } from 'react-native';
import type { WeeklySlot } from '@/lib/schedule';
import { colors } from '@/constants/colors';

// DB: 0=Mo … 6=So
const DAY_LABELS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

interface Props {
  slots: WeeklySlot[];
  onChange: (slots: WeeklySlot[]) => void;
}

export function WeekScheduleEditor({ slots, onChange }: Props) {
  const byDay = new Map(slots.map((s) => [s.day, s]));

  function toggleDay(day: number) {
    if (byDay.has(day)) {
      onChange(slots.filter((s) => s.day !== day));
    } else {
      onChange([...slots, { day, time: '18:00' }].sort((a, b) => a.day - b.day));
    }
  }

  function setTime(day: number, time: string) {
    onChange(slots.map((s) => (s.day === day ? { ...s, time } : s)));
  }

  return (
    <View>
      <View className="flex-row justify-between">
        {DAY_LABELS.map((label, day) => {
          const active = byDay.has(day);
          return (
            <TouchableOpacity
              key={day}
              onPress={() => toggleDay(day)}
              activeOpacity={0.7}
              className={`h-10 w-10 items-center justify-center rounded-full border-[0.5px] ${active ? 'border-success bg-success/20' : 'border-border bg-surface'}`}
            >
              <Text className={`text-small ${active ? 'font-semibold text-success' : 'text-text'}`}>
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {slots.length > 0 ? (
        <View className="mt-3 gap-2">
          {slots
            .slice()
            .sort((a, b) => a.day - b.day)
            .map((s) => (
              <View
                key={s.day}
                className="flex-row items-center justify-between rounded-xl border-[0.5px] border-border bg-surface px-3 py-2"
              >
                <Text className="text-body text-text">{DAY_LABELS[s.day]}</Text>
                <TextInput
                  value={s.time ?? ''}
                  onChangeText={(v) => setTime(s.day, v)}
                  placeholder="18:00"
                  placeholderTextColor={colors.textTertiary}
                  className="w-24 rounded-lg border-[0.5px] border-border bg-surface-elevated px-3 py-1.5 text-center text-body text-text"
                />
              </View>
            ))}
        </View>
      ) : null}
    </View>
  );
}
