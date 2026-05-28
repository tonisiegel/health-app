// =====================================================
// HealthHub Schema v2 - TypeScript Types
// Spiegelt docs/05_schema_v2.sql.
// =====================================================

// ----- Enums -----

export type WorkoutCategory =
  | 'training_strength'
  | 'training_plyo'
  | 'training_core'
  | 'mobility'
  | 'cardio'
  | 'other';

export type EventType = 'workout' | 'external_activity';

export type EventStatus =
  | 'planned'
  | 'in_progress'
  | 'completed'
  | 'skipped'
  | 'moved_out'
  | 'moved_in';

export type SymptomInputType = 'scale_0_10' | 'yes_no';
export type ProblemStatus = 'active' | 'solved';
export type CheckInType = 'scheduled' | 'spontaneous';
export type WeightTimeOfDay = 'morning' | 'evening';

// ----- Trainings / Aktivitäten -----

export interface Workout {
  id: string;
  name: string;
  category: WorkoutCategory;
  description: string | null;
  estimated_duration_min: number | null;
  location: string | null;
  is_active: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Exercise {
  id: string;
  name: string;
  category: string | null;
  default_unit: string | null;
  notes: string | null;
  is_elbow_safe: boolean | null;
  created_at: string;
}

export interface WorkoutExercise {
  id: string;
  workout_id: string;
  exercise_id: string;
  sort_order: number;
  sets: number | null;
  reps: number | null;
  duration_sec: number | null;
  rest_sec: number | null;
  notes: string | null;
  is_alternative: boolean;
  alternative_for: string | null;
}

export interface WorkoutExerciseWithExercise extends WorkoutExercise {
  exercise: Exercise;
}

export interface ExternalActivityType {
  id: string;
  name: string;
  color: string | null;
  default_duration_min: number | null;
  default_location: string | null;
  default_notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface WeeklySchedule {
  id: string;
  workout_id: string | null;
  external_activity_id: string | null;
  day_of_week: number;
  default_time: string | null;
  is_active: boolean;
  notes: string | null;
}

// ----- Events -----

export interface AppEvent {
  id: string;
  event_type: EventType;
  workout_id: string | null;
  external_activity_id: string | null;
  scheduled_date: string;
  scheduled_time: string | null;
  status: EventStatus;
  started_at: string | null;
  completed_at: string | null;
  duration_min: number | null;
  notes: string | null;
  carried_over_from: string | null;
  moved_to_date: string | null;
  health_connect_activity_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface EventWithRefs extends AppEvent {
  workout: Pick<Workout, 'name' | 'category' | 'location' | 'estimated_duration_min'> | null;
  external_activity: Pick<ExternalActivityType, 'name' | 'color' | 'default_location' | 'default_duration_min'> | null;
}

// View v_today_events
export interface TodayEventView {
  id: string;
  event_type: EventType;
  scheduled_date: string;
  scheduled_time: string | null;
  status: EventStatus;
  carried_over_from: string | null;
  event_name: string | null;
  workout_category: WorkoutCategory | null;
  workout_location: string | null;
  estimated_duration_min: number | null;
  activity_color: string | null;
  notes: string | null;
}

// View v_current_week_events
export interface WeekEventView {
  id: string;
  event_type: EventType;
  scheduled_date: string;
  day_name: string;
  scheduled_time: string | null;
  status: EventStatus;
  event_name: string | null;
  workout_category: WorkoutCategory | null;
  activity_color: string | null;
}

// ----- Logs -----

export interface EventExerciseLog {
  id: string;
  event_id: string;
  exercise_id: string;
  workout_exercise_id: string | null;
  set_number: number;
  reps_done: number | null;
  weight_kg: number | null;
  duration_sec: number | null;
  rpe: number | null;
  is_skipped: boolean;
  notes: string | null;
  logged_at: string;
}

// ----- Probleme + Symptome -----

export interface Problem {
  id: string;
  name: string;
  description: string | null;
  status: ProblemStatus;
  check_in_time: string | null;
  check_in_enabled: boolean;
  solved_at: string | null;
  reactivated_at: string | null;
  notes: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Symptom {
  id: string;
  problem_id: string;
  name: string;
  input_type: SymptomInputType;
  scale_min: number;
  scale_max: number;
  sort_order: number;
  is_active: boolean;
  notes: string | null;
  created_at: string;
}

export interface SymptomLogSession {
  id: string;
  problem_id: string;
  check_in_type: CheckInType;
  logged_at: string;
  comment: string | null;
  created_at: string;
}

export interface SymptomLogValue {
  id: string;
  session_id: string;
  symptom_id: string;
  value_numeric: number | null;
  value_bool: boolean | null;
  created_at: string;
}

// ----- Stats -----

export interface WeightLog {
  id: string;
  logged_date: string;
  time_of_day: WeightTimeOfDay | null;
  weight_kg: number;
  notes: string | null;
  created_at: string;
}

export interface WaterLog {
  id: string;
  logged_date: string;
  amount_ml: number;
  updated_at: string;
  created_at: string;
}

export interface StepsLog {
  id: string;
  logged_date: string;
  steps: number;
  source: string | null;
  updated_at: string;
  created_at: string;
}

export interface SleepLog {
  id: string;
  sleep_date: string;
  bedtime: string | null;
  wake_time: string | null;
  duration_min: number | null;
  quality: number | null;
  notes: string | null;
  created_at: string;
}

export interface Supplement {
  id: string;
  name: string;
  default_dose: string | null;
  default_timing: string | null;
  notes: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface SupplementLog {
  id: string;
  supplement_id: string;
  logged_date: string;
  dose_taken: string | null;
  taken_at: string;
  notes: string | null;
  created_at: string;
}

// ----- User Settings -----

export interface UserSettings {
  id: 1;
  water_goal_ml: number;
  steps_goal: number;
  notif_event_1h_before: boolean;
  notif_event_at_time: boolean;
  notif_problem_check_in: boolean;
  notif_sleep_morning: boolean;
  notif_weight_morning: boolean;
  notif_water_evening: boolean;
  notif_steps_evening: boolean;
  notif_carry_over_morning: boolean;
  updated_at: string;
}
