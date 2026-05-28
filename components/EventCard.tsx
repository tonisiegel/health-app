import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { TodayEventView } from '@/lib/types';
import { eventAccentColor, workoutCategoryTwClass, colors } from '@/constants/colors';
import { formatTime, formatDuration } from '@/lib/date-utils';

interface Props {
  event: TodayEventView;
  onLongPress?: (event: TodayEventView) => void;
}

export function EventCard({ event, onLongPress }: Props) {
  const router = useRouter();
  const tw = workoutCategoryTwClass(event.workout_category);
  const done = event.status === 'completed';
  const inProgress = event.status === 'in_progress';
  const skipped = event.status === 'skipped';
  const movedIn = event.status === 'moved_in' || !!event.carried_over_from;
  const accent = eventAccentColor(event.workout_category, event.activity_color);
  const dimmed = done || skipped ? 'opacity-60' : '';

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={() => router.push({ pathname: '/event/[id]', params: { id: event.id } })}
      onLongPress={onLongPress ? () => onLongPress(event) : undefined}
      delayLongPress={350}
      className={`${tw.bg} ${dimmed} mb-3 flex-row items-center overflow-hidden rounded-2xl border-[0.5px] border-border`}
    >
      <View style={{ width: 3, backgroundColor: accent, alignSelf: 'stretch' }} />
      <View className="flex-1 px-4 py-3">
        <Text className="text-small text-text-secondary">
          {[formatTime(event.scheduled_time), event.workout_location].filter(Boolean).join(' · ')}
        </Text>
        <Text className="mt-0.5 text-body font-medium text-text">{event.event_name ?? '—'}</Text>
        {event.estimated_duration_min ? (
          <Text className="mt-0.5 text-caption text-text-tertiary">
            {formatDuration(event.estimated_duration_min)}
          </Text>
        ) : null}
        {movedIn && !done && !skipped ? (
          <Text className="mt-0.5 text-caption text-warning">→ heute</Text>
        ) : null}
      </View>
      <View className="pr-4">
        {done ? (
          <Ionicons name="checkmark-circle" size={26} color={colors.success} />
        ) : skipped ? (
          <Ionicons name="close-circle-outline" size={26} color={colors.textTertiary} />
        ) : inProgress ? (
          <Ionicons name="ellipsis-horizontal-circle" size={26} color={accent} />
        ) : (
          <Ionicons name="play-circle" size={26} color={accent} />
        )}
      </View>
    </TouchableOpacity>
  );
}
