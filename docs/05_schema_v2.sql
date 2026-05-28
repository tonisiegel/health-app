-- =====================================================
-- HealthHub Schema v2 - Migration
-- =====================================================
-- WICHTIG: Vor Ausführung Backup machen!
-- Supabase Dashboard → Database → Backups → Create manual backup
-- =====================================================

-- =====================================================
-- TEIL 1: Alte Tabellen umbenennen für Migration (idempotent)
-- =====================================================

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'sessions') then
    alter table sessions rename to _legacy_sessions;
  end if;
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'session_logs') then
    alter table session_logs rename to _legacy_session_logs;
  end if;
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'symptom_types') then
    alter table symptom_types rename to _legacy_symptom_types;
  end if;
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'symptom_logs') then
    alter table symptom_logs rename to _legacy_symptom_logs;
  end if;
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'supplements') and
     not exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = '_legacy_supplements') then
    alter table supplements rename to _legacy_supplements;
  end if;
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'supplement_logs') and
     not exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = '_legacy_supplement_logs') then
    alter table supplement_logs rename to _legacy_supplement_logs;
  end if;
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'routines') then
    alter table routines rename to workouts;
  end if;
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'routine_items') then
    alter table routine_items rename to workout_exercises;
  end if;
end $$;

-- spalte routine_id in workout_exercises umbenennen (falls noch nicht passiert)
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'workout_exercises' and column_name = 'routine_id'
  ) then
    alter table workout_exercises rename column routine_id to workout_id;
  end if;
end $$;

-- Views droppen (werden neu erstellt)
drop view if exists v_today_sessions;
drop view if exists v_current_week_sessions;

-- alte Funktion droppen
drop function if exists generate_sessions(int);

-- weekly_schedule erweitern
alter table weekly_schedule rename column routine_id to workout_id;
alter table weekly_schedule add column external_activity_id uuid;
-- entweder workout_id ODER external_activity_id, nicht beides
alter table weekly_schedule drop constraint if exists weekly_schedule_routine_id_fkey;

-- =====================================================
-- TEIL 2: Neue ENUMS (idempotent)
-- =====================================================

do $$ begin
  create type event_type as enum ('workout', 'external_activity');
exception when duplicate_object then null; end $$;

do $$ begin
  create type event_status as enum ('planned', 'in_progress', 'completed', 'skipped', 'moved_out', 'moved_in');
exception when duplicate_object then null; end $$;

do $$ begin
  create type symptom_input_type as enum ('scale_0_10', 'yes_no');
exception when duplicate_object then null; end $$;

do $$ begin
  create type problem_status as enum ('active', 'solved');
exception when duplicate_object then null; end $$;

do $$ begin
  create type check_in_type as enum ('scheduled', 'spontaneous');
exception when duplicate_object then null; end $$;

-- =====================================================
-- TEIL 3: Neue Tabellen: Externe Aktivitäten
-- =====================================================

create table if not exists external_activity_types (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  color text default '#6B7280',
  default_duration_min int,
  default_location text,
  default_notes text,
  is_active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- weekly_schedule: kann jetzt Workout ODER External-Activity referenzieren
alter table weekly_schedule add constraint weekly_schedule_workout_or_activity
  check (
    (workout_id is not null and external_activity_id is null) or
    (workout_id is null and external_activity_id is not null)
  );

alter table weekly_schedule
  add constraint fk_weekly_schedule_external_activity
  foreign key (external_activity_id) references external_activity_types(id) on delete cascade;

alter table weekly_schedule
  add constraint fk_weekly_schedule_workout
  foreign key (workout_id) references workouts(id) on delete cascade;

-- =====================================================
-- TEIL 4: Neue Tabelle: Events (ersetzt sessions)
-- =====================================================

create table if not exists events (
  id uuid primary key default gen_random_uuid(),
  event_type event_type not null,
  workout_id uuid references workouts(id) on delete cascade,
  external_activity_id uuid references external_activity_types(id) on delete cascade,
  scheduled_date date not null,
  scheduled_time time,
  status event_status default 'planned',
  started_at timestamptz,
  completed_at timestamptz,
  duration_min int,
  notes text,
  carried_over_from uuid references events(id) on delete set null,
  moved_to_date date,
  health_connect_activity_id text,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  constraint event_must_reference_workout_or_activity check (
    (event_type = 'workout' and workout_id is not null and external_activity_id is null) or
    (event_type = 'external_activity' and external_activity_id is not null and workout_id is null)
  )
);

-- =====================================================
-- TEIL 5: Neue Tabelle: Logs pro Übungs-Satz im Event
-- =====================================================

create table if not exists event_exercise_logs (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references events(id) on delete cascade,
  exercise_id uuid references exercises(id) on delete restrict,
  workout_exercise_id uuid references workout_exercises(id) on delete set null,
  set_number int not null,
  reps_done int,
  weight_kg numeric(5,2),
  duration_sec int,
  rpe int check (rpe between 1 and 10),
  is_skipped boolean default false,
  notes text,
  logged_at timestamptz default now()
);

create index if not exists idx_event_exercise_logs_event on event_exercise_logs(event_id);
create index if not exists idx_event_exercise_logs_exercise on event_exercise_logs(exercise_id);

-- =====================================================
-- TEIL 6: Probleme + Symptome (neues Modell)
-- =====================================================

create table if not exists problems (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  status problem_status default 'active',
  check_in_time time default '21:00',
  check_in_enabled boolean default true,
  solved_at timestamptz,
  reactivated_at timestamptz,
  notes text,
  sort_order int default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists symptoms (
  id uuid primary key default gen_random_uuid(),
  problem_id uuid references problems(id) on delete cascade,
  name text not null,
  input_type symptom_input_type not null,
  scale_min int default 0,
  scale_max int default 10,
  sort_order int default 0,
  is_active boolean default true,
  notes text,
  created_at timestamptz default now()
);

-- Ein "Check-In" ist eine Session, die mehrere Symptom-Werte erfasst
create table if not exists symptom_log_sessions (
  id uuid primary key default gen_random_uuid(),
  problem_id uuid references problems(id) on delete cascade,
  check_in_type check_in_type not null,
  logged_at timestamptz default now(),
  comment text,
  created_at timestamptz default now()
);

-- Die einzelnen Werte pro Symptom in einer Check-In-Session
create table if not exists symptom_log_values (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references symptom_log_sessions(id) on delete cascade,
  symptom_id uuid references symptoms(id) on delete cascade,
  value_numeric int,
  value_bool boolean,
  created_at timestamptz default now()
);

create index if not exists idx_symptom_log_sessions_problem on symptom_log_sessions(problem_id);
create index if not exists idx_symptom_log_sessions_logged on symptom_log_sessions(logged_at);
create index if not exists idx_symptom_log_values_session on symptom_log_values(session_id);

-- =====================================================
-- TEIL 7: Stats-Tabellen
-- =====================================================

create table if not exists weight_logs (
  id uuid primary key default gen_random_uuid(),
  logged_date date not null,
  time_of_day text check (time_of_day in ('morning', 'evening')),
  weight_kg numeric(5,2) not null,
  notes text,
  created_at timestamptz default now(),
  unique (logged_date, time_of_day)
);

create table if not exists water_logs (
  id uuid primary key default gen_random_uuid(),
  logged_date date not null unique,
  amount_ml int not null default 0,
  updated_at timestamptz default now(),
  created_at timestamptz default now()
);

create table if not exists steps_logs (
  id uuid primary key default gen_random_uuid(),
  logged_date date not null unique,
  steps int not null default 0,
  source text default 'manual',
  updated_at timestamptz default now(),
  created_at timestamptz default now()
);

-- sleep_logs: bestehende Tabelle erweitern um benötigte Felder
alter table sleep_logs
  add column if not exists notes text;

-- Stars 1-5 statt 1-10 für Qualität (constraint anpassen)
alter table sleep_logs drop constraint if exists sleep_logs_quality_check;
alter table sleep_logs add constraint sleep_logs_quality_check
  check (quality between 1 and 5);

-- =====================================================
-- TEIL 8: Supplements (neu)
-- =====================================================

create table if not exists supplements (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  default_dose text,
  default_timing text,
  notes text,
  is_active boolean default true,
  sort_order int default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists supplement_logs (
  id uuid primary key default gen_random_uuid(),
  supplement_id uuid references supplements(id) on delete cascade,
  logged_date date not null,
  dose_taken text,
  taken_at timestamptz default now(),
  notes text,
  created_at timestamptz default now(),
  unique (supplement_id, logged_date)
);

create index if not exists idx_supplement_logs_date on supplement_logs(logged_date);

-- =====================================================
-- TEIL 9: User-Settings (Tagesziele etc.)
-- =====================================================

create table if not exists user_settings (
  id int primary key default 1,
  water_goal_ml int default 2500,
  steps_goal int default 8000,
  notif_event_1h_before boolean default true,
  notif_event_at_time boolean default true,
  notif_problem_check_in boolean default true,
  notif_sleep_morning boolean default true,
  notif_weight_morning boolean default true,
  notif_water_evening boolean default true,
  notif_steps_evening boolean default true,
  notif_carry_over_morning boolean default true,
  updated_at timestamptz default now(),
  constraint single_row check (id = 1)
);

insert into user_settings (id) values (1) on conflict do nothing;

-- =====================================================
-- TEIL 10: Funktionen
-- =====================================================

-- generate_events: ersetzt generate_sessions
create or replace function generate_events(days_ahead int default 14)
returns table (
  generated_date date,
  event_name text,
  status text
)
language plpgsql
security invoker
as $$
declare
  target_date date;
  ws record;
  iso_dow int;
  event_kind event_type;
  event_name_local text;
begin
  for i in 0..days_ahead loop
    target_date := current_date + i;
    iso_dow := extract(isodow from target_date)::int - 1;

    for ws in
      select s.workout_id, s.external_activity_id, s.default_time,
             coalesce(w.name, ea.name) as name,
             case
               when s.workout_id is not null then 'workout'::event_type
               else 'external_activity'::event_type
             end as ev_type
      from weekly_schedule s
      left join workouts w on w.id = s.workout_id
      left join external_activity_types ea on ea.id = s.external_activity_id
      where s.day_of_week = iso_dow
        and s.is_active = true
        and (
          (s.workout_id is not null and w.is_active = true) or
          (s.external_activity_id is not null and ea.is_active = true)
        )
    loop
      if not exists (
        select 1 from events ev
        where ev.scheduled_date = target_date
          and (
            (ws.workout_id is not null and ev.workout_id = ws.workout_id) or
            (ws.external_activity_id is not null and ev.external_activity_id = ws.external_activity_id)
          )
          and ev.status not in ('moved_out')
      ) then
        insert into events (
          event_type, workout_id, external_activity_id,
          scheduled_date, scheduled_time, status
        )
        values (
          ws.ev_type, ws.workout_id, ws.external_activity_id,
          target_date, ws.default_time, 'planned'
        );
        return query select target_date, ws.name, 'created'::text;
      else
        return query select target_date, ws.name, 'exists'::text;
      end if;
    end loop;
  end loop;
end;
$$;

-- carry_over_unfinished_events: verschiebt verpasste Events auf heute
create or replace function carry_over_unfinished_events()
returns table (
  carried_event_id uuid,
  original_date date,
  event_name text
)
language plpgsql
security invoker
as $$
declare
  ev record;
  new_event_id uuid;
begin
  for ev in
    select e.id, e.event_type, e.workout_id, e.external_activity_id,
           e.scheduled_date, e.scheduled_time,
           coalesce(w.name, ea.name) as name
    from events e
    left join workouts w on w.id = e.workout_id
    left join external_activity_types ea on ea.id = e.external_activity_id
    where e.scheduled_date < current_date
      and e.status = 'planned'
  loop
    -- erzeuge neues Event für heute
    insert into events (
      event_type, workout_id, external_activity_id,
      scheduled_date, scheduled_time, status,
      carried_over_from
    )
    values (
      ev.event_type, ev.workout_id, ev.external_activity_id,
      current_date, ev.scheduled_time, 'planned',
      ev.id
    )
    returning id into new_event_id;

    -- altes Event auf moved_out setzen
    update events
    set status = 'moved_out', moved_to_date = current_date
    where id = ev.id;

    return query select new_event_id, ev.scheduled_date, ev.name;
  end loop;
end;
$$;

-- =====================================================
-- TEIL 11: Views
-- =====================================================

create view v_today_events
with (security_invoker = true) as
select
  e.id,
  e.event_type,
  e.scheduled_date,
  e.scheduled_time,
  e.status,
  e.carried_over_from,
  coalesce(w.name, ea.name) as event_name,
  w.category as workout_category,
  w.location as workout_location,
  w.estimated_duration_min,
  ea.color as activity_color,
  e.notes
from events e
left join workouts w on w.id = e.workout_id
left join external_activity_types ea on ea.id = e.external_activity_id
where e.scheduled_date = current_date
  and e.status != 'moved_out'
order by e.scheduled_time nulls last;

create view v_current_week_events
with (security_invoker = true) as
select
  e.id,
  e.event_type,
  e.scheduled_date,
  to_char(e.scheduled_date, 'Day') as day_name,
  e.scheduled_time,
  e.status,
  coalesce(w.name, ea.name) as event_name,
  w.category as workout_category,
  ea.color as activity_color
from events e
left join workouts w on w.id = e.workout_id
left join external_activity_types ea on ea.id = e.external_activity_id
where e.scheduled_date between date_trunc('week', current_date)::date
                          and (date_trunc('week', current_date) + interval '6 days')::date
  and e.status != 'moved_out'
order by e.scheduled_date, e.scheduled_time nulls last;

-- =====================================================
-- TEIL 12: RLS für neue Tabellen
-- =====================================================

alter table external_activity_types enable row level security;
alter table events                  enable row level security;
alter table event_exercise_logs     enable row level security;
alter table problems                enable row level security;
alter table symptoms                enable row level security;
alter table symptom_log_sessions    enable row level security;
alter table symptom_log_values      enable row level security;
alter table weight_logs             enable row level security;
alter table water_logs              enable row level security;
alter table steps_logs              enable row level security;
alter table supplements             enable row level security;
alter table supplement_logs         enable row level security;
alter table user_settings           enable row level security;

drop policy if exists "auth full access" on external_activity_types;
create policy "auth full access" on external_activity_types for all to authenticated using (true) with check (true);
drop policy if exists "auth full access" on events;
create policy "auth full access" on events                  for all to authenticated using (true) with check (true);
drop policy if exists "auth full access" on event_exercise_logs;
create policy "auth full access" on event_exercise_logs     for all to authenticated using (true) with check (true);
drop policy if exists "auth full access" on problems;
create policy "auth full access" on problems                for all to authenticated using (true) with check (true);
drop policy if exists "auth full access" on symptoms;
create policy "auth full access" on symptoms                for all to authenticated using (true) with check (true);
drop policy if exists "auth full access" on symptom_log_sessions;
create policy "auth full access" on symptom_log_sessions    for all to authenticated using (true) with check (true);
drop policy if exists "auth full access" on symptom_log_values;
create policy "auth full access" on symptom_log_values      for all to authenticated using (true) with check (true);
drop policy if exists "auth full access" on weight_logs;
create policy "auth full access" on weight_logs             for all to authenticated using (true) with check (true);
drop policy if exists "auth full access" on water_logs;
create policy "auth full access" on water_logs              for all to authenticated using (true) with check (true);
drop policy if exists "auth full access" on steps_logs;
create policy "auth full access" on steps_logs              for all to authenticated using (true) with check (true);
drop policy if exists "auth full access" on supplements;
create policy "auth full access" on supplements             for all to authenticated using (true) with check (true);
drop policy if exists "auth full access" on supplement_logs;
create policy "auth full access" on supplement_logs         for all to authenticated using (true) with check (true);
drop policy if exists "auth full access" on user_settings;
create policy "auth full access" on user_settings           for all to authenticated using (true) with check (true);

-- =====================================================
-- TEIL 13: Daten-Migration von Legacy zu neuen Tabellen
-- =====================================================

-- a) Symptome migrieren
-- Wir mappen das alte Modell (eine flache symptom_types-Tabelle)
-- in das neue Modell mit Problemen und Symptomen.

-- Problem 1: Ellenbogen rechts
insert into problems (name, description, check_in_time, status, sort_order)
values (
  'Ellenbogen rechts',
  'Ulnaris-Irritation, mediale Druckschmerzen + intermittierendes Kribbeln',
  '21:00', 'active', 1
);

-- Symptome dazu
insert into symptoms (problem_id, name, input_type, sort_order)
select id, 'Druckschmerz medial', 'scale_0_10', 1 from problems where name = 'Ellenbogen rechts';

insert into symptoms (problem_id, name, input_type, sort_order)
select id, 'Kribbeln kleiner Finger', 'yes_no', 2 from problems where name = 'Ellenbogen rechts';

insert into symptoms (problem_id, name, input_type, sort_order)
select id, 'Taubheit Hand', 'yes_no', 3 from problems where name = 'Ellenbogen rechts';

insert into symptoms (problem_id, name, input_type, sort_order)
select id, 'Griffkraft subjektiv', 'scale_0_10', 4 from problems where name = 'Ellenbogen rechts';

-- Problem 2: Knie (Patellatendinopathie)
insert into problems (name, description, check_in_time, status, sort_order)
values (
  'Knie (Patellatendinopathie)',
  'Patellaspitzen-Schmerzen, aktuell stabil unter Management',
  '21:00', 'active', 2
);

insert into symptoms (problem_id, name, input_type, sort_order)
select id, 'Schmerz Patellaspitze', 'scale_0_10', 1 from problems where name like 'Knie%';

-- b) Supplements migrieren aus legacy
insert into supplements (name, default_dose, default_timing, notes, sort_order)
select name, default_dose, default_timing, notes,
       row_number() over (order by name)
from _legacy_supplements
where is_active = true;

-- c) Externe Aktivität: Volleyball (war bisher als Workout modelliert)
-- Lege Volleyball als external_activity_type an, wenn es als Workout existiert
do $$
declare
  volleyball_workout_id uuid;
  volleyball_activity_id uuid;
  ws record;
begin
  select id into volleyball_workout_id from workouts where name like '%Volleyball%';

  if volleyball_workout_id is not null then
    -- Neue Aktivität anlegen
    insert into external_activity_types (name, color, default_duration_min, default_location)
    values ('Volleyball', '#3B82F6', 90, 'Volleyballhalle')
    returning id into volleyball_activity_id;

    -- Wochenplan-Einträge umhängen
    update weekly_schedule
    set workout_id = null, external_activity_id = volleyball_activity_id
    where workout_id = volleyball_workout_id;

    -- Altes Volleyball-Workout deaktivieren (nicht löschen, falls referenziert)
    update workouts set is_active = false where id = volleyball_workout_id;
  end if;
end $$;

-- d) Default-Tagesziele in user_settings sind bereits gesetzt durch DEFAULT-Werte

-- =====================================================
-- TEIL 14: Initiale Events generieren
-- =====================================================

select * from generate_events(14);

-- =====================================================
-- TEIL 15: Trigger für updated_at
-- =====================================================

drop trigger if exists trg_routines_updated on workouts;
drop trigger if exists trg_sessions_updated on _legacy_sessions;

drop trigger if exists trg_workouts_updated on workouts;
create trigger trg_workouts_updated
  before update on workouts
  for each row execute function set_updated_at();

drop trigger if exists trg_events_updated on events;
create trigger trg_events_updated
  before update on events
  for each row execute function set_updated_at();

drop trigger if exists trg_problems_updated on problems;
create trigger trg_problems_updated
  before update on problems
  for each row execute function set_updated_at();

drop trigger if exists trg_external_activities_updated on external_activity_types;
create trigger trg_external_activities_updated
  before update on external_activity_types
  for each row execute function set_updated_at();

drop trigger if exists trg_supplements_updated on supplements;
create trigger trg_supplements_updated
  before update on supplements
  for each row execute function set_updated_at();

drop trigger if exists trg_user_settings_updated on user_settings;
create trigger trg_user_settings_updated
  before update on user_settings
  for each row execute function set_updated_at();

-- =====================================================
-- Fertig. Prüfen:
-- select count(*) from events where status = 'planned';
-- select count(*) from problems;
-- select count(*) from supplements;
-- =====================================================
