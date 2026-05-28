import { format, parseISO, startOfWeek, addDays, isSameDay, isBefore, startOfDay } from 'date-fns';
import { de } from 'date-fns/locale';
import { formatInTimeZone, toZonedTime } from 'date-fns-tz';

export const APP_TZ = 'Europe/Berlin';

export function todayBerlin(): Date {
  return toZonedTime(new Date(), APP_TZ);
}

export function isoDateBerlin(date: Date = new Date()): string {
  return formatInTimeZone(date, APP_TZ, 'yyyy-MM-dd');
}

export function parseDbDate(dateStr: string): Date {
  // Database date is 'YYYY-MM-DD' (date) or ISO timestamp. Treat YYYY-MM-DD as local Berlin date.
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return toZonedTime(parseISO(`${dateStr}T00:00:00Z`), APP_TZ);
  }
  return toZonedTime(parseISO(dateStr), APP_TZ);
}

export function formatHeader(date: Date): { weekday: string; full: string } {
  return {
    weekday: format(date, 'EEEE', { locale: de }),
    full: format(date, 'd. MMMM', { locale: de }),
  };
}

export function formatTime(time: string | null | undefined): string {
  if (!time) return '';
  const m = time.match(/^(\d{2}):(\d{2})/);
  return m ? `${m[1]}:${m[2]}` : time;
}

export function formatShortDate(date: Date): { day: string; num: string } {
  return {
    day: format(date, 'EEEEEE', { locale: de }).toUpperCase(),
    num: format(date, 'd', { locale: de }),
  };
}

export function weekStart(date: Date = todayBerlin()): Date {
  return startOfWeek(date, { weekStartsOn: 1 });
}

export function weekDays(startMonday: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => addDays(startMonday, i));
}

export function formatWeekRange(start: Date): string {
  const end = addDays(start, 6);
  return `${format(start, 'd. MMM', { locale: de })} – ${format(end, 'd. MMM', { locale: de })}`;
}

export function isToday(date: Date): boolean {
  return isSameDay(date, todayBerlin());
}

export function isPast(date: Date): boolean {
  return isBefore(startOfDay(date), startOfDay(todayBerlin()));
}

// DB day_of_week mapping: 0=Mo, 6=So.  JS getDay(): 0=So, 6=Sa.
export function jsDayToDbDay(jsDay: number): number {
  return (jsDay + 6) % 7;
}

export function dbDayToJsDay(dbDay: number): number {
  return (dbDay + 1) % 7;
}

export function formatDuration(min: number | null | undefined): string {
  if (!min) return '';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const rest = min % 60;
  return rest ? `${h}h ${rest}min` : `${h}h`;
}
