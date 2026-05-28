import { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { supabase } from '@/lib/supabase';
import type { TodayEventView } from '@/lib/types';
import { todayBerlin, formatHeader } from '@/lib/date-utils';
import { EventCard } from '@/components/EventCard';
import { EventQuickMenu } from '@/components/EventQuickMenu';
import { AddEventModal } from '@/components/AddEventModal';
import { colors } from '@/constants/colors';

export default function HeuteScreen() {
  const [events, setEvents] = useState<TodayEventView[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [menuTarget, setMenuTarget] = useState<TodayEventView | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  const today = todayBerlin();
  const header = formatHeader(today);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('v_today_events')
      .select('*')
      .order('scheduled_time', { ascending: true, nullsFirst: false });
    if (error) {
      console.warn(error);
      Alert.alert('Fehler', error.message);
      setEvents([]);
    } else {
      setEvents((data ?? []) as TodayEventView[]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      setLoading(true);
      load().finally(() => mounted && setLoading(false));
      return () => {
        mounted = false;
      };
    }, [load]),
  );

  async function onRefresh() {
    setRefreshing(true);
    const { error: carryErr } = await supabase.rpc('carry_over_unfinished_events');
    if (carryErr) console.warn('carry_over_unfinished_events:', carryErr.message);
    await load();
    setRefreshing(false);
  }

  const summary = useMemo(() => {
    const total = events.length;
    const done = events.filter((e) => e.status === 'completed').length;
    const skipped = events.filter((e) => e.status === 'skipped').length;
    return { total, done, skipped };
  }, [events]);

  const menuEvent = useMemo(() => {
    if (!menuTarget) return null;
    return {
      id: menuTarget.id,
      event_type: menuTarget.event_type,
      scheduled_time: menuTarget.scheduled_time,
    };
  }, [menuTarget]);

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-bg">
      <View className="flex-row items-end justify-between px-5 pb-3 pt-2">
        <View>
          <Text className="text-small capitalize text-text-secondary">{header.weekday}</Text>
          <Text className="mt-0.5 text-heading-lg font-semibold text-text">{header.full}</Text>
        </View>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => setAddOpen(true)}
          className="h-9 w-9 items-center justify-center rounded-full border-[0.5px] border-border bg-surface"
          accessibilityLabel="Spontane Aktivität eintragen"
        >
          <Ionicons name="add" size={20} color={colors.text} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.text} />
        </View>
      ) : (
        <FlatList
          data={events}
          keyExtractor={(e) => e.id}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, paddingTop: 8 }}
          renderItem={({ item }) => (
            <EventCard event={item} onLongPress={(ev) => setMenuTarget(ev)} />
          )}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.textSecondary}
              colors={[colors.text]}
            />
          }
          ListEmptyComponent={
            <View className="items-center px-6 py-12">
              <Ionicons name="bed-outline" size={36} color={colors.textTertiary} />
              <Text className="mt-3 text-body text-text-secondary">
                Heute kein Training oder Aktivität geplant
              </Text>
              <Text className="mt-1 text-small text-text-tertiary">Ruhetag · Mobility ist immer ok</Text>
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => setAddOpen(true)}
                className="mt-5 flex-row items-center gap-2 rounded-2xl border-[0.5px] border-border bg-surface px-4 py-3"
              >
                <Ionicons name="add" size={18} color={colors.text} />
                <Text className="text-body text-text">Spontane Aktivität eintragen</Text>
              </TouchableOpacity>
            </View>
          }
          ListFooterComponent={
            summary.total > 0 ? (
              <View className="mt-2 rounded-2xl border-[0.5px] border-border bg-surface px-4 py-3">
                <Text className="text-small text-text-secondary">
                  {summary.done} / {summary.total} erledigt
                  {summary.skipped > 0 ? ` · ${summary.skipped} ausgelassen` : ''}
                </Text>
              </View>
            ) : null
          }
        />
      )}

      {menuEvent ? (
        <EventQuickMenu
          visible={!!menuTarget}
          event={menuEvent}
          onClose={() => setMenuTarget(null)}
          onDone={() => {
            setMenuTarget(null);
            load();
          }}
        />
      ) : null}

      <AddEventModal
        visible={addOpen}
        onClose={() => setAddOpen(false)}
        onSaved={() => {
          setAddOpen(false);
          load();
        }}
      />
    </SafeAreaView>
  );
}
