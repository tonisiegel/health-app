import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { WeekEventView } from '@/lib/types';
import { eventAccentColor, colors } from '@/constants/colors';
import { formatShortDate, formatTime, isToday, isPast } from '@/lib/date-utils';

interface Props {
  date: Date;
  events: WeekEventView[];
  expanded: boolean;
  onToggle: () => void;
}

export function WeekRow({ date, events, expanded, onToggle }: Props) {
  const router = useRouter();
  const short = formatShortDate(date);
  const today = isToday(date);
  const past = isPast(date);

  const completed = events.length > 0 && events.every((e) => e.status === 'completed');
  const inProgress = events.some((e) => e.status === 'in_progress');
  const missed = past && !today && events.length > 0 && !completed;

  const names = events.map((e) => e.event_name ?? '—').join(', ');

  return (
    <View
      className={`mb-2 rounded-2xl border-[0.5px] border-border ${today ? 'bg-surface-elevated' : 'bg-surface'}`}
    >
      <TouchableOpacity activeOpacity={0.7} onPress={onToggle} className="flex-row items-center px-4 py-3">
        <View className="w-12 items-center">
          <Text className={`text-caption ${today ? 'text-success' : 'text-text-tertiary'}`}>{short.day}</Text>
          <Text className={`text-heading font-semibold ${today ? 'text-text' : 'text-text-secondary'}`}>
            {short.num}
          </Text>
        </View>
        <View className="ml-2 flex-1">
          {events.length === 0 ? (
            <Text className="text-small text-text-tertiary">Ruhetag</Text>
          ) : (
            <Text className="text-body text-text" numberOfLines={2}>
              {names}
            </Text>
          )}
        </View>
        <View className="ml-2">
          {today ? (
            <View className="rounded-full bg-success px-2.5 py-1">
              <Text className="text-caption font-semibold text-bg">heute</Text>
            </View>
          ) : completed ? (
            <Ionicons name="checkmark-circle" size={22} color={colors.success} />
          ) : inProgress ? (
            <ActivityIndicator size="small" color={colors.warning} />
          ) : missed ? (
            <View className="h-5 w-5 rounded-full border-[1.5px] border-text-tertiary" />
          ) : events.length > 0 ? (
            <Ionicons name="chevron-down" size={20} color={colors.textTertiary} />
          ) : null}
        </View>
      </TouchableOpacity>

      {expanded && events.length > 0 ? (
        <View className="border-t-[0.5px] border-border pb-2">
          {events.map((e) => (
            <TouchableOpacity
              key={e.id}
              activeOpacity={0.7}
              onPress={() => router.push({ pathname: '/event/[id]', params: { id: e.id } })}
              className="flex-row items-center px-4 py-2"
            >
              <View
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: eventAccentColor(e.workout_category, e.activity_color),
                  marginRight: 10,
                }}
              />
              <Text className="flex-1 text-body text-text">{e.event_name ?? '—'}</Text>
              <Text className="text-small text-text-tertiary">{formatTime(e.scheduled_time)}</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} style={{ marginLeft: 6 }} />
            </TouchableOpacity>
          ))}
        </View>
      ) : null}
    </View>
  );
}
