import type { WorkoutCategory } from '@/lib/types';

export const colors = {
  bg: '#0F0F10',
  surface: '#1A1A1D',
  surfaceElevated: '#252528',
  border: '#2D2D31',
  text: '#F5F5F7',
  textSecondary: '#A0A0A8',
  textTertiary: '#6B6B72',

  // Workout-Kategorien
  strength: '#A78BFA',
  plyo: '#F59E0B',
  core: '#EC4899',
  mobility: '#10B981',

  // Externe Aktivitäten (Default-Farben)
  volleyball: '#3B82F6',
  cardio: '#EF4444',
  hiking: '#84CC16',
  activityDefault: '#6B7280',

  // Stats (Phase 3+)
  sleep: '#8B5CF6',
  weight: '#F59E0B',
  water: '#06B6D4',
  steps: '#10B981',
  supplements: '#EC4899',

  success: '#10B981',
  warning: '#F59E0B',
  danger: '#EF4444',
} as const;

export function workoutCategoryColor(category: WorkoutCategory | null | undefined): string {
  switch (category) {
    case 'training_strength':
      return colors.strength;
    case 'training_plyo':
      return colors.plyo;
    case 'training_core':
      return colors.core;
    case 'mobility':
      return colors.mobility;
    case 'cardio':
      return colors.cardio;
    default:
      return colors.textSecondary;
  }
}

// Liefert die Akzentfarbe für ein Event aus der v_today_events / v_current_week_events View:
// Workouts → kategorie-basiert, externe Aktivitäten → activity_color aus DB.
export function eventAccentColor(
  workoutCategory: WorkoutCategory | null | undefined,
  activityColor: string | null | undefined,
): string {
  if (activityColor) return activityColor;
  return workoutCategoryColor(workoutCategory);
}

export function workoutCategoryTwClass(category: WorkoutCategory | null | undefined): {
  bg: string;
} {
  switch (category) {
    case 'training_strength':
      return { bg: 'bg-strength/10' };
    case 'training_plyo':
      return { bg: 'bg-plyo/10' };
    case 'training_core':
      return { bg: 'bg-core/10' };
    case 'mobility':
      return { bg: 'bg-mobility/10' };
    case 'cardio':
      return { bg: 'bg-warning/10' };
    default:
      return { bg: 'bg-surface' };
  }
}
