import { supabase } from './supabase';
import { isoDateBerlin, todayBerlin } from './date-utils';

// Ein wöchentlicher Slot: day_of_week (0=Mo … 6=So) + optionale Zeit "HH:MM".
export interface WeeklySlot {
  day: number;
  time: string | null;
}

export type ScheduleOwnerType = 'workout' | 'external_activity';

// Setzt den kompletten Wochenplan für ein Workout ODER eine externe Aktivität neu:
// alte Einträge dieses Owners löschen, dann die übergebenen Slots einfügen.
export async function syncWeeklySchedule(
  ownerType: ScheduleOwnerType,
  ownerId: string,
  slots: WeeklySlot[],
): Promise<{ error: string | null }> {
  const ownerColumn = ownerType === 'workout' ? 'workout_id' : 'external_activity_id';

  const { error: delErr } = await supabase
    .from('weekly_schedule')
    .delete()
    .eq(ownerColumn, ownerId);
  if (delErr) return { error: delErr.message };

  if (slots.length === 0) return { error: null };

  const rows = slots.map((s) => ({
    workout_id: ownerType === 'workout' ? ownerId : null,
    external_activity_id: ownerType === 'external_activity' ? ownerId : null,
    day_of_week: s.day,
    default_time: s.time,
    is_active: true,
  }));
  const { error: insErr } = await supabase.from('weekly_schedule').insert(rows);
  return { error: insErr?.message ?? null };
}

// Lädt die aktuellen Wochenplan-Slots eines Owners.
export async function loadWeeklySlots(
  ownerType: ScheduleOwnerType,
  ownerId: string,
): Promise<WeeklySlot[]> {
  const ownerColumn = ownerType === 'workout' ? 'workout_id' : 'external_activity_id';
  const { data, error } = await supabase
    .from('weekly_schedule')
    .select('day_of_week, default_time')
    .eq(ownerColumn, ownerId);
  if (error || !data) return [];
  return data.map((r: { day_of_week: number; default_time: string | null }) => ({
    day: r.day_of_week,
    time: r.default_time ? r.default_time.slice(0, 5) : null,
  }));
}

// Nach einer Wochenplan-Änderung: zukünftige *planned* Events dieses Owners löschen
// (abgeschlossene / laufende / verschobene bleiben unangetastet) und neu generieren.
export async function regenerateFutureEvents(
  ownerType: ScheduleOwnerType,
  ownerId: string,
): Promise<{ error: string | null }> {
  const ownerColumn = ownerType === 'workout' ? 'workout_id' : 'external_activity_id';
  const today = isoDateBerlin(todayBerlin());

  const { error: delErr } = await supabase
    .from('events')
    .delete()
    .eq(ownerColumn, ownerId)
    .eq('status', 'planned')
    .gte('scheduled_date', today);
  if (delErr) return { error: delErr.message };

  const { error: genErr } = await supabase.rpc('generate_events', { days_ahead: 14 });
  return { error: genErr?.message ?? null };
}
