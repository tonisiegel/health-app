import { useCallback, useState } from 'react';
import { View, Text, ScrollView, RefreshControl, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { addDays, format } from 'date-fns';
import { de } from 'date-fns/locale';
import { supabase } from '@/lib/supabase';
import type { WeekEventView } from '@/lib/types';
import { weekStart, weekDays, formatWeekRange, isoDateBerlin, isToday } from '@/lib/date-utils';
import { WeekRow } from '@/components/WeekRow';
import { colors } from '@/constants/colors';

export default function PlanScreen() {
  const [start, setStart] = useState<Date>(weekStart());
  const [events, setEvents] = useState<WeekEventView[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const days = weekDays(start);

  const load = useCallback(async (weekFrom: Date) => {
    const from = isoDateBerlin(weekFrom);
    const to = isoDateBerlin(addDays(weekFrom, 6));
    const { data, error } = await supabase
      .from('v_current_week_events')
      .select('*')
      .gte('scheduled_date', from)
      .lte('scheduled_date', to)
      .order('scheduled_time', { ascending: true, nullsFirst: false });
    if (error) {
      console.warn(error);
      Alert.alert('Fehler', error.message);
      setEvents([]);
    } else {
      setEvents((data ?? []) as WeekEventView[]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      setLoading(true);
      const todayDay = days.find(isToday);
      if (todayDay) setExpanded(format(todayDay, 'yyyy-MM-dd'));
      load(start).finally(() => mounted && setLoading(false));
      return () => {
        mounted = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [start, load]),
  );

  async function onRefresh() {
    setRefreshing(true);
    await load(start);
    setRefreshing(false);
  }

  function shiftWeek(delta: number) {
    setStart((prev) => addDays(prev, delta * 7));
    setExpanded(null);
  }

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-bg">
      <View className="flex-row items-end justify-between px-5 pb-3 pt-2">
        <View>
          <Text className="text-small text-text-secondary">
            {format(start, 'MMMM', { locale: de })}
          </Text>
          <Text className="mt-0.5 text-heading-lg font-semibold text-text">Diese Woche</Text>
          <Text className="mt-0.5 text-small text-text-tertiary">{formatWeekRange(start)}</Text>
        </View>
        <View className="flex-row gap-2">
          <NavBtn label="←" onPress={() => shiftWeek(-1)} />
          <NavBtn label="Heute" onPress={() => setStart(weekStart())} small />
          <NavBtn label="→" onPress={() => shiftWeek(1)} />
        </View>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.text} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, paddingTop: 8 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.textSecondary}
              colors={[colors.text]}
            />
          }
        >
          {days.map((d) => {
            const key = format(d, 'yyyy-MM-dd');
            const dayEvents = events.filter((e) => e.scheduled_date === key);
            return (
              <WeekRow
                key={key}
                date={d}
                events={dayEvents}
                expanded={expanded === key}
                onToggle={() => setExpanded((prev) => (prev === key ? null : key))}
              />
            );
          })}
          <Text className="mt-3 text-center text-caption text-text-tertiary">
            {formatWeekRange(start)} · KW {format(start, 'I', { locale: de })}
          </Text>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function NavBtn({ label, onPress, small }: { label: string; onPress: () => void; small?: boolean }) {
  return (
    <Text
      onPress={onPress}
      className={`rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-text ${small ? 'text-small' : 'text-body'}`}
    >
      {label}
    </Text>
  );
}
