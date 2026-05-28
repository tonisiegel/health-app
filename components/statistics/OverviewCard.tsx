import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/constants/colors';

interface Props {
  title: string;
  value: string;
  subtitle?: string;
  // Optional kleine Bar-Sparkline mit normalisierten Werten 0–1.
  sparkline?: (number | null)[];
  color?: string;
  onPress: () => void;
  fullWidth?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
}

export function OverviewCard({
  title,
  value,
  subtitle,
  sparkline,
  color = colors.warning,
  onPress,
  fullWidth = false,
  icon,
}: Props) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={fullWidth ? { width: '100%' } : { width: '48%' }}
      className="mb-3 rounded-2xl border-[0.5px] border-border bg-surface p-4"
    >
      <View className="flex-row items-center justify-between">
        <Text className="text-small text-text-secondary">{title}</Text>
        {icon ? <Ionicons name={icon} size={14} color={colors.textTertiary} /> : null}
      </View>
      <Text className="mt-1 text-heading font-semibold text-text">{value}</Text>
      {subtitle ? (
        <Text className="mt-0.5 text-caption text-text-tertiary">{subtitle}</Text>
      ) : null}
      {sparkline && sparkline.length > 0 ? (
        <View className="mt-2 h-7 flex-row items-end gap-[2px]">
          {sparkline.map((v, i) => {
            const hasValue = v != null && Number.isFinite(v);
            const ratio = hasValue ? Math.max(0, Math.min(1, v!)) : 0;
            return (
              <View
                key={i}
                style={{
                  flex: 1,
                  height: Math.max(2, ratio * 28),
                  backgroundColor: hasValue ? color : colors.border,
                  borderRadius: 1.5,
                }}
              />
            );
          })}
        </View>
      ) : null}
    </TouchableOpacity>
  );
}
