import { View, Text, TouchableOpacity } from 'react-native';

export type Range = 7 | 30 | 90 | 'all';

interface Props {
  value: Range;
  onChange: (range: Range) => void;
}

const OPTIONS: { label: string; value: Range }[] = [
  { label: '7T', value: 7 },
  { label: '30T', value: 30 },
  { label: '90T', value: 90 },
  { label: 'Alles', value: 'all' },
];

export function RangePicker({ value, onChange }: Props) {
  return (
    <View className="flex-row gap-2">
      {OPTIONS.map((o) => {
        const active = o.value === value;
        return (
          <TouchableOpacity
            key={o.label}
            onPress={() => onChange(o.value)}
            activeOpacity={0.7}
            className={`flex-1 items-center rounded-xl border-[0.5px] px-3 py-2 ${active ? 'border-success bg-success/10' : 'border-border bg-surface'}`}
          >
            <Text className={`text-small ${active ? 'text-success' : 'text-text'}`}>{o.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
