# Briefing für Claude Code: Gesundheits-App "HealthHub"

> Dieses Dokument enthält alle Informationen, die du brauchst, um die App aufzubauen. Lies es komplett, bevor du anfängst. Stell Rückfragen NUR bei echten Mehrdeutigkeiten - der Stack und die Entscheidungen stehen fest.

---

## 1. Was gebaut wird

Eine **persönliche Single-User Android-App** für Tonis Gesundheits-Routinen (Training, Mobility, Symptome, Supplements, Schlaf). Daten leben in einer bereits existierenden Supabase-Datenbank.

**Wichtig:** Die App ist nur für Toni. Kein Marketing, keine User-Verwaltung, kein Multi-Tenant. Ein hardcodierter Login reicht. Code soll lesbar und langfristig wartbar sein, nicht "produktionsreif".

---

## 2. Tech-Stack (festgelegt, nicht ändern)

- **Expo** (managed workflow, neueste stabile SDK)
- **React Native** (Version kommt mit Expo SDK)
- **TypeScript** (strict mode)
- **NativeWind** für Styling (Tailwind für RN)
- **Expo Router** für Navigation (file-based routing, Bottom Tabs)
- **@supabase/supabase-js** für DB-Zugriff
- **expo-secure-store** für Auth-Token-Persistenz
- **date-fns** für Datums-Handling (mit deutscher Locale)
- **react-native-reanimated** ist Teil von Expo, nicht extra installieren

**Plattform:** Nur Android. Toni hat kein iPhone. iOS-spezifische Anpassungen weglassen.

**Theme:** Dark Mode only. Kein Theme-Switcher.

---

## 3. Projekt-Setup-Befehle

```bash
npx create-expo-app@latest healthhub --template default
cd healthhub
npx expo install expo-router expo-secure-store expo-constants expo-linking expo-status-bar
npx expo install @supabase/supabase-js @react-native-async-storage/async-storage
npm install nativewind tailwindcss@^3.4.0
npm install -D @types/react
npm install date-fns
```

NativeWind v4 Setup folgt der offiziellen Doku: https://www.nativewind.dev/getting-started/expo-router
- `tailwind.config.js` anlegen
- `global.css` mit Tailwind-Directives
- `metro.config.js` und `babel.config.js` anpassen
- `nativewind-env.d.ts` für TypeScript

---

## 4. Supabase-Verbindung

Toni gibt dir folgende Werte separat (`.env`-Datei anlegen, in `.gitignore`):

```
EXPO_PUBLIC_SUPABASE_URL=https://xxxxx.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJ...
```

**Login-Flow:**
- Bei erstem Start: einfacher Login-Screen (Email/Passwort) mit Speicherung in SecureStore
- Bei weiteren Starts: Session aus SecureStore wiederherstellen, direkt rein
- Kein Sign-Up-Flow, kein Passwort-Reset (Account legt Toni selbst im Supabase-Dashboard an)

---

## 5. Datenmodell (bereits in Supabase angelegt)

### Vollständiges Schema

Siehe Anhang A am Ende dieses Dokuments. Wichtigste Tabellen für die App:

- `routines` - Vorlagen (z.B. "Beintag Workplace Gym")
- `exercises` - Übungs-Katalog
- `routine_items` - Übungen pro Routine (mit Sätzen/Reps/Pausen)
- `weekly_schedule` - Default-Wochenplan (welche Routine an welchem Wochentag)
- `sessions` - konkrete geplante/gemachte Sessions an konkreten Tagen
- `session_logs` - geloggte Sätze pro Session
- `symptom_types` + `symptom_logs` - Symptom-Tracking
- `supplements` + `supplement_logs` - Supplement-Tracking
- `sleep_logs` - Schlaf-Tracking

### RPC-Funktion

Es gibt eine bereits angelegte SQL-Funktion `generate_sessions(days_ahead int)`, die aus dem Wochenplan konkrete Sessions generiert. Idempotent. App ruft beim Start auf:

```ts
await supabase.rpc('generate_sessions', { days_ahead: 14 })
```

### Views (lesend)

- `v_today_sessions` - alle Sessions für heute, mit Routine-Name + Kategorie + Location
- `v_current_week_sessions` - aktuelle Woche

---

## 6. App-Struktur

```
app/
├── _layout.tsx              # Root layout, Auth-Check
├── (auth)/
│   └── login.tsx            # Login-Screen
├── (tabs)/
│   ├── _layout.tsx          # Bottom Tabs (Heute / Plan / Tracking)
│   ├── index.tsx            # Tab: Heute
│   ├── plan.tsx             # Tab: Plan (Wochenübersicht)
│   └── tracking.tsx         # Tab: Tracking (Symptome/Supps/Schlaf)
└── session/
    └── [id].tsx             # Session-Detail-Screen (Training durchführen)

components/
├── SessionCard.tsx          # Karte für eine Session (im Heute-Screen)
├── WeekRow.tsx              # Eine Tageszeile im Wochenplan
├── ExerciseItem.tsx         # Übung mit Sätze-Tracking
├── SymptomLogger.tsx        # Modal/Sheet für Symptom-Eintrag
└── SupplementLogger.tsx     # Modal/Sheet für Supplement-Eintrag

lib/
├── supabase.ts              # Supabase-Client + Auth-Persistenz
├── types.ts                 # TypeScript-Types für DB-Tabellen
└── date-utils.ts            # Deutsche Datums-Helpers

constants/
└── colors.ts                # Dark-Theme-Farben (siehe unten)
```

---

## 7. Design-Spezifikation

### Theme: Dark Mode

**Farbpalette** (in `constants/colors.ts` zentralisieren):

```ts
export const colors = {
  bg: '#0F0F10',           // Haupthintergrund (fast schwarz)
  surface: '#1A1A1D',      // Karten / Surfaces
  surfaceElevated: '#252528', // Modals, gehobene Surfaces
  border: '#2D2D31',
  text: '#F5F5F7',
  textSecondary: '#A0A0A8',
  textTertiary: '#6B6B72',

  // Kategorie-Akzente (subtil, NICHT grell)
  volleyball: '#3B82F6',    // Blau
  strength: '#A78BFA',      // Lila
  plyo: '#F59E0B',          // Amber
  core: '#EC4899',          // Pink
  mobility: '#10B981',      // Teal/Grün
  knee: '#10B981',          // Teal

  success: '#10B981',
  warning: '#F59E0B',
  danger: '#EF4444',
}
```

Verwende diese als Tailwind-Custom-Colors. Beispiel: `bg-bg`, `text-text`, `border-border`, `bg-strength/15` für Akzent-Karten.

### Typografie

- Standard-System-Font (San Francisco / Roboto)
- Größen: 11px (caption), 13px (small), 15px (body), 18px (heading), 22px (large heading)
- Weights: 400 (regular), 500 (medium), 600 (semibold)

### Komponenten-Stil

- Karten: `bg-surface`, `rounded-2xl`, `border border-border` (0.5px-Effekt mit `border-[0.5px]`)
- Padding innen: `px-4 py-3` für kleine Karten, `p-4` für große
- Kategorie-Akzente: linker Border (3px) in Kategorie-Farbe + leichter Tint im Background (z.B. `bg-volleyball/10`)
- Buttons: bei primärer Aktion `bg-success` mit weißem Text, sonst `border border-border` mit `bg-surface`
- Icons: `@expo/vector-icons` (Ionicons oder Feather), 20-22px, Farbe matched Text oder Kategorie

### Screens-Beschreibung

#### Screen 1: Heute (`app/(tabs)/index.tsx`)

Oberer Header:
- Wochentag (klein, secondary) + Datum (groß, primary): "Dienstag · 19. Mai"
- Rechts: Kalender-Icon (nicht klickbar, dekorativ)

Hauptbereich: Liste der heutigen Sessions als Karten, sortiert nach `scheduled_time`.

Jede Session-Karte:
- Linker Border 3px in Kategorie-Farbe
- Subtiler Background-Tint der Kategorie-Farbe (10% Opacity)
- Oben: Zeit · Ort (klein, secondary)
- Darunter: Routine-Name (medium weight)
- Rechts: Play-Icon → tap führt zu `/session/[id]`

Wenn Session bereits `completed`: gedämpfter Stil, Check-Icon statt Play.

Unten (sticky oder am Ende der Liste):
- Zwei kleine Buttons nebeneinander: "Symptom" + "Supplement"
- Tap öffnet jeweils ein Bottom-Sheet/Modal zum schnellen Eintragen

Pull-to-refresh: lädt heute-Sessions neu.

Empty-State (keine Sessions heute): "Heute kein Training geplant" + sympathische Linie.

#### Screen 2: Plan (`app/(tabs)/plan.tsx`)

Oberer Header: "Diese Woche" + Untertitel mit Datumsbereich

Liste der 7 Wochentage (Mo-So). Jede Zeile:
- Links: zweizeiliger Datums-Block (MO / 18)
- Mitte: kommagetrennte Liste der Routine-Namen des Tages
- Rechts: Status-Icon
  - Alle completed → grüner Check
  - Mindestens eine in_progress → Spinner
  - Heute → "heute"-Pill
  - Verpasst (Datum < heute, nicht completed) → grauer Kreis

Tap auf Zeile expandiert sie inline → zeigt die einzelnen Sessions des Tages, jeweils tap → `/session/[id]`.

Optional, wenn einfach: Swipe nach links/rechts für nächste/vorige Woche.

#### Screen 3: Tracking (`app/(tabs)/tracking.tsx`)

Drei Sektionen untereinander:

**Symptome** (oben, wichtigste Sektion):
- Übersicht der `symptom_types` mit aktuellem Wert (letzter Log) und Mini-Trend (7-Tage-Sparkline wenn möglich, sonst nur Wert)
- Tap auf einen Symptom-Typ → Detail-View mit History + neuer Eintrag

**Supplements**:
- Liste der `supplements` mit Toggle "heute genommen ja/nein"
- Tap auf Listenelement → History

**Schlaf**:
- Letzte 7 Tage als kompakte Liste: Datum · Dauer · Qualität
- Plus-Button: Neuen Eintrag für heute (oder gestern, wenn gestern noch fehlt)

#### Screen 4: Session-Detail (`app/session/[id].tsx`)

Stack-Screen (nicht Tab), erreichbar von Heute oder Plan.

Header:
- Zurück-Pfeil oben links
- Routine-Name (groß)
- Datum · Zeit · Geschätzte Dauer

Body: Liste der `routine_items` der zugehörigen Routine, geordnet nach `sort_order`.

Jede Übung:
- Name + Soll-Vorgabe (z.B. "4 × 8 · 120s Pause")
- Falls `notes` vorhanden: kursiv darunter (z.B. "Alternative bei besetztem Rack: Step Downs")
- Sätze-Grid: pro geplantem Satz ein tap-bares Feld → tap markiert Satz als done
- Optional: longpress auf Satz → Modal für Gewicht/Reps eintragen (in `session_logs` schreiben)

Alternativen (`is_alternative = true`): in einer ausklappbaren Sektion "Alternativen" am Ende der Hauptübung oder direkt darunter, gedämpft dargestellt.

Floating Action Button unten oder Bottom-Button:
- "Session abschließen" → setzt `sessions.status = 'completed'` und `completed_at = now()`
- Vorher kurze Bestätigung wenn nicht alle Sätze done sind ("Trotzdem abschließen?")

---

## 8. Datenfluss / State

- **Keine** komplexe State-Management-Lib (kein Redux, kein Zustand). React State + useEffect reicht für diese App-Größe.
- Daten werden bei Screen-Focus neu geladen (`useFocusEffect` von Expo Router).
- Optimistische Updates für: Satz-Abhaken, Symptom-Toggle. Bei Fehler revert + Toast.
- Toast-Library: `react-native-toast-message` oder einfach `Alert.alert` für Fehler. Bei Erfolg subtil oder gar nicht.

---

## 9. Aufbau-Reihenfolge

Bau in dieser Reihenfolge auf, damit du jeden Schritt einzeln testen kannst:

1. **Projekt-Setup** + NativeWind + Expo Router + TypeScript strict
2. **Supabase-Client** in `lib/supabase.ts` mit SecureStore-Persistenz
3. **Types** aus dem DB-Schema generieren (siehe Anhang A) - in `lib/types.ts`
4. **Login-Screen** funktional (Email/Passwort → SecureStore → Session)
5. **Tab-Layout** mit drei leeren Screens
6. **Heute-Screen** mit echten Daten aus `v_today_sessions`
7. **Plan-Screen** mit Wochenübersicht
8. **Session-Detail-Screen** mit Übungs-Liste und Sätze-Tracking
9. **Tracking-Screen** mit den drei Sektionen
10. **Polish**: Pull-to-refresh, Empty States, Loading States, kleine Animationen

Nach Schritt 6 sollte Toni die App bereits sinnvoll testen können.

---

## 10. Was NICHT bauen

- Onboarding-Flow / Tutorial
- Settings-Screen (kommt später)
- Statistiken / Charts (kommt später)
- Notifications / Reminders (kommt später)
- Sync-Status-Indikatoren (online-only ist ok)
- Offline-Modus
- Mehrsprachigkeit (alles auf Deutsch hardcoded ist ok)

---

## 11. Code-Stil-Vorgaben

- TypeScript strict mode, **keine** `any`s
- Funktionale Components mit Hooks, **keine** Class Components
- Named Exports bevorzugen
- Komponenten kurz halten (<150 Zeilen idealerweise), bei Bedarf splitten
- Kommentare nur wenn der Code nicht selbsterklärend ist, dann auf Deutsch ok
- Fehler-Handling: jeder Supabase-Call in try/catch, Fehler in Konsole + User-Toast
- Keine inline-Styles wenn NativeWind das gleiche kann

---

## 12. Wichtige Gotchas

- **NativeWind v4 vs v3**: Bei Problemen mit v4 (z.B. mit Expo Router) auf v3 zurückfallen. Doku-Stand prüfen.
- **Expo Router + (tabs)**: Folder-Namen in Klammern erscheinen NICHT in der URL, sind nur Routing-Gruppen.
- **Time-Zones**: Supabase liefert `timestamptz` als ISO-String in UTC. In der App immer mit `date-fns-tz` auf `Europe/Berlin` lokalisieren, sonst falsche Tage.
- **Wochen-Berechnung**: ISO-Woche, Montag = Start. `date-fns` `startOfWeek` mit `weekStartsOn: 1`.
- **day_of_week-Mapping**: Im Schema 0=Mo, 6=So. In JS `getDay()` 0=So, 6=Sa. Konvertieren mit Helper.

---

## 13. Lieferung

Wenn die App in einem Schritt der Aufbau-Reihenfolge fertig ist, jeweils:
- Klare Zusammenfassung was funktioniert
- Klare Liste was als nächstes kommt
- Falls Annahmen getroffen wurden, die Toni anders entscheiden könnte: kurz erwähnen

Am Ende: README.md mit Setup-Anleitung für später (falls Toni das Projekt mal von einem anderen Rechner klont).

---

## Anhang A: DB-Schema (zur Type-Generation)

```sql
-- ENUMS
create type routine_category as enum (
  'training_strength', 'training_plyo', 'training_volleyball',
  'training_core', 'mobility', 'cardio', 'other'
);

create type session_status as enum (
  'planned', 'in_progress', 'completed', 'skipped', 'moved'
);

-- TABELLEN (Kurzform)
routines:
  id uuid PK, name text, category routine_category, description text,
  estimated_duration_min int, location text, is_active bool, notes text,
  created_at timestamptz, updated_at timestamptz

exercises:
  id uuid PK, name text unique, category text, default_unit text,
  notes text, is_elbow_safe bool, created_at timestamptz

routine_items:
  id uuid PK, routine_id uuid FK→routines, exercise_id uuid FK→exercises,
  sort_order int, sets int, reps int, duration_sec int, rest_sec int,
  notes text, is_alternative bool, alternative_for uuid FK→routine_items

weekly_schedule:
  id uuid PK, routine_id uuid FK→routines, day_of_week int (0-6),
  default_time time, is_active bool, notes text

sessions:
  id uuid PK, routine_id uuid FK→routines, scheduled_date date,
  scheduled_time time, status session_status, started_at timestamptz,
  completed_at timestamptz, notes text, moved_from_date date,
  created_at timestamptz, updated_at timestamptz

session_logs:
  id uuid PK, session_id uuid FK→sessions, exercise_id uuid FK→exercises,
  set_number int, reps_done int, weight_kg numeric, duration_sec int,
  rpe int (1-10), notes text, logged_at timestamptz

symptom_types:
  id uuid PK, name text unique, body_region text, scale_min int,
  scale_max int, is_active bool, notes text, created_at timestamptz

symptom_logs:
  id uuid PK, symptom_type_id uuid FK→symptom_types, logged_date date,
  logged_time time, value int, has_symptom bool, trigger_context text,
  notes text, created_at timestamptz

supplements:
  id uuid PK, name text unique, default_dose text, default_timing text,
  is_active bool, notes text, created_at timestamptz

supplement_logs:
  id uuid PK, supplement_id uuid FK→supplements, taken_date date,
  taken_time time, dose text, notes text, created_at timestamptz

sleep_logs:
  id uuid PK, sleep_date date unique, bedtime time, wake_time time,
  duration_min int, quality int (1-10), notes text, created_at timestamptz
```

**Tipp:** Du kannst Types auch automatisch generieren lassen mit:
```bash
npx supabase gen types typescript --project-id <id> > lib/types.ts
```

---

## Anhang B: Aktueller Stand der Seed-Daten

Folgende Inhalte sind bereits in der DB:

**Routinen:**
- Beintag Workplace Gym (training_strength, 60min)
- Plyo + Oberkörper Workplace (training_plyo, 50min)
- Volleyball Vereinstraining (training_volleyball, 90min)
- Core Anti-Rotation (training_core, 20min)
- Core Dynamic/Rotation (training_core, 20min)
- Tägliche Mobility (mobility, 10min)
- Knie-Stabilität (mobility, 10min)

**Wochenplan (Default):**
- Mo: Beintag (18:00) - hat eine Notiz wegen Timing-Konflikt mit Di-Volleyball
- Di: Volleyball (19:00) + Knie-Stab (20:30) + Mobility (21:00)
- Mi: Core Anti-Rotation (18:00) + Knie-Stab (20:30) + Mobility (21:00)
- Do: Plyo + Oberkörper (12:00) + Mobility (21:00)
- Fr: Volleyball (19:00) + Knie-Stab (20:30) + Mobility (21:00)
- Sa: Knie-Stab (20:30) + Mobility (21:00)
- So: Core Dynamic/Rotation (18:00) + Knie-Stab (20:30) + Mobility (21:00)

**Symptom-Typen:**
- Ellenbogen Druckschmerz medial (0-10)
- Kribbeln kleiner Finger (Ja/Nein oder 0-10)
- Taubheit Hand (Warnzeichen)
- Griffkraft subjektiv (0-10, 10=normal)
- Knie Patellaspitze (0-10)

**Supplements:**
- Magnesium (300-400mg, abends)
- Natrium/Salz (1-2g, vor/während Training)