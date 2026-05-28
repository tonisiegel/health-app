import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { addDays, format } from 'date-fns';
import { de } from 'date-fns/locale';
import { todayBerlin, isoDateBerlin } from '@/lib/date-utils';
import { colors } from '@/constants/colors';

interface Props {
  // Welche Tage anbieten (Default: heute + nächste 7 Tage).
  rangeDays?: number;
  // ISO-Datum (YYYY-MM-DD), das aktuell gewählt ist
  selectedDate: string | null;
  onSelect: (isoDate: string) => void;
  // Bei false: heutiges Datum mit anbieten. Bei true: erst ab morgen.
  startTomorrow?: boolean;
}

export function DayPicker({ rangeDays = 7, selectedDate, onSelect, startTomorrow = false }: Props) {
  const start = startTomorrow ? addDays(todayBerlin(), 1) : todayBerlin();
  const days = Array.from({ length: rangeDays }, (_, i) => addDays(start, i));

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {days.map((d) => {
        const iso = isoDateBerlin(d);
        const isSelected = iso === selectedDate;
        return (
          <TouchableOpacity
            key={iso}
            onPress={() => onSelect(iso)}
            activeOpacity={0.7}
            className={`min-w-[60px] items-center rounded-xl border-[0.5px] px-3 py-2 ${isSelected ? 'border-success bg-success/20' : 'border-border bg-surface'}`}
          >
            <Text
              className={`text-caption ${isSelected ? 'text-success' : 'text-text-tertiary'}`}
              style={isSelected ? { color: colors.success } : undefined}
            >
              {format(d, 'EEEEEE', { locale: de }).toUpperCase()}
            </Text>
            <Text className={`mt-0.5 text-body font-semibold ${isSelected ? 'text-success' : 'text-text'}`}>
              {format(d, 'd. MMM', { locale: de })}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}
