# Briefing v2 für Claude Code: HealthHub (vollständig)

> Dieses Briefing ersetzt das vorherige (`docs/briefing.md`). Es ist ein großes Refactoring der bestehenden App. Bestehende Screens (Heute, Plan, Tracking, Session-Detail) sind die Basis und werden erweitert/ersetzt. Stack bleibt: Expo + NativeWind + Supabase + Expo Router.
>
> **Lies das komplett bevor du anfängst.** Bau in den Phasen aus Abschnitt 11 ab. Stell Rückfragen nur bei echten Mehrdeutigkeiten - die meisten Entscheidungen sind festgelegt.

---

## 1. Was sich grundlegend ändert

Die App wird vom **Anzeige-Tracker** zum **konfigurierbaren Tagesbegleiter**. Drei zentrale Konzepte ersetzen die bisherige Struktur:

### Konzept-Trennung (wichtig!)
- **Ereignisse**: Sachen mit Zeitpunkt, die du *tust* (Workouts, externe Aktivitäten). Haben Start-Button, Status (anstehend/erledigt/verschoben/ausgelassen).
- **Probleme + Symptome**: deine konfigurierbaren gesundheitlichen Baustellen mit Skalen-Eingaben und täglichen Check-ins.
- **Stats**: feste Werte-Tracker (Schlaf, Gewicht, Wasser, Schritte, Supplements). Hardcodierte Stats, konfigurierbar nur in Details (Ziele, Supplement-Liste).

**Supplements sind NICHT mehr Ereignisse**, sondern leben in den Stats als Checkbox-Sektion.

### Neue Tab-Struktur (Bottom Tabs)
1. **Tag** (Hausicon) - Tagesübersicht mit Ereignissen
2. **Probleme** (Herz/Verband-Icon) - aktive gesundheitliche Themen + Symptom-Check-ins
3. **Stats** (Tropfen oder Bar-Chart Icon) - Schlaf, Gewicht, Wasser, Schritte, Supplements
4. **Statistik** (Trend/Graph Icon) - Langzeit-Verläufe und Auswertungen
5. **Einstellungen** (Zahnrad) - alle Konfigurationen zentral

---

## 2. Tech-Stack (bleibt)

- Expo SDK 54, React 19, RN 0.81, TypeScript strict
- NativeWind v4, Expo Router v6
- @supabase/supabase-js mit SecureStore-Persistenz
- date-fns mit deutscher Locale (Europe/Berlin)

**Neu hinzu (für Charts in Statistik):**
- `victory-native` ODER `react-native-gifted-charts` für Liniengraphen. Empfehlung: `react-native-gifted-charts` (einfacher API, gute Defaults).
- Installation: `npx expo install react-native-gifted-charts react-native-linear-gradient react-native-svg`

**Optional später (Phase 6):**
- `expo-notifications` für Push
- `react-native-health-connect` für Samsung Health / Health Connect

---

## 3. Datenmodell-Erweiterung

Die bisherigen Tabellen werden umgestaltet bzw. erweitert. **Migration-Script liegt als `05_schema_v2.sql` separat bei** und wird vor App-Änderungen ausgeführt.

### Übersicht der Änderungen
- `routines` wird zu `workouts` (Tabelle umbenennen oder neue parallele Tabelle)
- `routine_items` wird zu `workout_exercises`
- `exercises` bleibt
- `weekly_schedule` wird allgemeiner: kann Workouts UND externe Aktivitäten aufnehmen
- `sessions` wird zu `events` (allgemeiner Ereignis-Begriff)
- `session_logs` wird zu `event_exercise_logs`
- Neue Tabellen: `external_activity_types`, `problems`, `symptoms`, `symptom_logs`, `problem_check_ins`, `weight_logs`, `water_logs`, `steps_logs`, `supplements` (umstrukturieren), `supplement_logs`
- `sleep_logs` bleibt aber mit zusätzlichen Feldern
- Alte `symptom_types`/`symptom_logs` werden migriert in neues `problems`/`symptoms`/`symptom_logs`-Modell

Genaue Schema-Definition siehe `05_schema_v2.sql`.

---

## 4. Screen-Spezifikationen

### 4.1 Tab: Tag (`app/(tabs)/index.tsx`)

Header:
- Wochentag + Datum (Mittwoch · 20. Mai)
- Rechts: kein dekoratives Icon mehr, stattdessen kleines `+` für spontane Ereignis-Eintragung (öffnet Modal mit Auswahl: externe Aktivität / Symptom-Eintrag spontan)

Liste der heutigen `events`, sortiert nach `scheduled_time`:

Jede Ereignis-Karte zeigt:
- Linker Border 3px in Kategorie-Farbe (Workout-Kategorie oder external_activity-Farbe)
- Subtiler Background-Tint (10%)
- Oben: Zeit + ggf. Ort (z.B. "18:00 · Workplace Gym")
- Routine-/Aktivitätsname (medium weight)
- Status-Icon rechts:
  - `planned`: Play-Icon, Tap → Detail
  - `in_progress`: Spinner
  - `completed`: Check, gedämpfte Karte
  - `skipped`: durchgestrichener Kreis, gedämpfte Karte
  - `moved_in`: kleines "→ heute"-Label (übertragen von gestern)

Long-Press auf eine Karte öffnet Schnellmenü:
- "Auf anderen Tag verschieben"
- "Heute auslassen"
- "Abschließen ohne Tracking" (kurzer Schnellzugriff, z.B. wenn man Mobility ohne Detail-Tracking durchgemacht hat)

**Auto-Übertrag-Logik (wichtig):**
- Beim App-Start (oder bei Mitternacht): Funktion `carry_over_unfinished_events()` aufrufen
- Findet alle Events mit `scheduled_date < heute` und `status = 'planned'`
- Erzeugt für heute ein neues Event mit `status = 'planned'` und `carried_over_from = alte_event_id`
- Altes Event bekommt Status `moved_out` (sichtbar im Plan mit Hinweis "verschoben auf 21.05")

Bottom-Sektion:
- Kein Symptom/Supplement-Button mehr (sind jetzt in Probleme/Stats)
- Stattdessen ggf. ein "Heute-Resümee"-Block ganz unten: "3/4 erledigt · 1 ausgelassen"

Pull-to-refresh: lädt heute neu + ruft `carry_over_unfinished_events()` auf.

Empty-State: "Heute kein Training oder Aktivität geplant" + Button "Spontane Aktivität eintragen".

### 4.2 Tab: Probleme (`app/(tabs)/problems.tsx`)

Header: "Aktuelle Probleme" + rechts kleines `+` für neues Problem anlegen.

Liste aktiver Probleme (nicht-gelöst). Pro Problem eine ausführliche Karte:

```
┌──────────────────────────────────────┐
│ Ellenbogen rechts                    │
│ Letzter Check-in: heute 09:00        │
│                                       │
│ Druckschmerz medial:    [3 / 10]    │
│ Kribbeln kleiner Finger:[ja]         │
│ Griffkraft subjektiv:   [8 / 10]    │
│                                       │
│ Mini-Verlauf (7 Tage, alle Symptome) │
│ ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ │
│                                       │
│ [Check-in jetzt] [Spontan loggen]    │
└──────────────────────────────────────┘
```

Tap auf Karte → Problem-Detail-Screen (`app/problem/[id].tsx`):
- Großer Verlaufsgraph mit allen Symptomen des Problems im selben Graph (verschiedene Linien-Farben)
- Zeitraum-Umschalter (7/30/90/Alles)
- Liste aller Symptome mit Mini-Trend
- History-Liste (chronologisch absteigend): jeder Eintrag mit Datum, Werten und ggf. Kommentar
- Buttons unten: "Check-in", "Spontan loggen", "Problem lösen"

Bei "Problem lösen": Bestätigungsdialog → Status `solved`, `solved_at = now()`. Problem verschwindet von der Hauptliste.

Unten auf der Probleme-Seite: kleine ausklappbare Sektion "Gelöste Probleme" mit Liste. Tap auf Eintrag → Problem-Detail (read-only Modus). Reaktivieren-Button.

**Check-in-Flow (wenn Push-Notification getappt oder Button "Check-in jetzt"):**
- Bottom-Sheet/Modal mit allen Symptomen des Problems
- Jedes Symptom mit seiner Eingabeart (Skala/Slider 0-10 oder Toggle Ja/Nein)
- Optional Kommentarfeld unten
- "Speichern" → schreibt einen `symptom_log_session` (Pseudoname) mit allen Werten + Kommentar + `check_in_type = 'scheduled'`

**Spontan-loggen:**
- Gleicher Bottom-Sheet, aber `check_in_type = 'spontaneous'` und mit aktuellem Zeitstempel

### 4.3 Tab: Stats (`app/(tabs)/stats.tsx`)

Eine scrollbare Seite mit Sektionen untereinander. Header oben: "Heute · 20. Mai".

#### Sektion Schlaf
- Karte mit letzten Schlaf-Eintrag: Zeit, Dauer, Sterne
- Button "Schlaf eintragen" → Modal:
  - Einschlafzeit (TimePicker, Default: 23:00 gestern)
  - Aufwachzeit (TimePicker, Default: 07:00 heute)
  - Dauer (auto, read-only)
  - Qualität (5 Sterne, tappable)
  - Notiz (optional, Textfeld)
  - "Speichern"
- Wenn heutiger/letzter Eintrag fehlt: Karte zeigt "Schlaf für gestern Nacht noch nicht eingetragen" mit Direkt-Tap-Button

#### Sektion Gewicht
- Aktueller Wert (z.B. "82.5 kg · morgens 06:45")
- Schnellbutton: Plus/Minus-Steps in 0.1kg
- Toggle "morgens/abends" oben
- Tap auf Wert öffnet Modal mit präziser Eingabe
- Bestätigungs-Button "Eintragen"

#### Sektion Wasser
- Großer "Heute"-Wert: "1250 / 2500 ml" mit Fortschrittsbalken
- Drei Buttons: +250ml, +500ml, +750ml
- Long-Press auf einen Button: freie Menge eintippen
- Tap auf den Tagesgesamtwert: Edit-Modal (Gesamtwert direkt überschreiben)

#### Sektion Schritte
- Heute-Wert: "8423 / 10000 Schritte" + Fortschrittsbalken
- Button "Schritte eintragen" → Modal mit Zahleneingabe (Default: letzter Wert)
- Hinweis: "Trag abends deine Schritte vom Wearable ein"

#### Sektion Supplements
- Header mit "Heute alle abhaken"-Checkbox (toggelt alle auf einmal)
- Liste deiner konfigurierten Supplements
- Jedes mit eigener Checkbox + Name + Standard-Dosis
- Tap auf Checkbox: bei abgehakt → `supplement_logs` Eintrag mit Standard-Dosis und now()
- Bei Wiederabhaken: Eintrag löschen (nicht updaten)
- Tap auf Supplement-Namen (nicht Checkbox): Long-Press öffnet Custom-Dosis-Eingabe

### 4.4 Tab: Statistik (`app/(tabs)/statistics.tsx`)

Hauptseite = Übersichtskarten in einem Grid (2 Spalten auf normalem Phone, 1 Spalte auf schmalem).

Karten-Reihenfolge:
1. **Workouts** (große Karte, ganze Breite) - Tap → Workout-Liste-View
2. **Schlaf-Trend** - kleine Karte mit 7-Tage-Sparkline + Durchschnittswert
3. **Gewicht-Trend** - kleine Karte mit 30-Tage-Sparkline + aktuell vs. vor 30 Tagen
4. **Wasser-Trend** - kleine Karte mit 7-Tage-Sparkline
5. **Schritte-Trend** - kleine Karte mit 7-Tage-Sparkline
6. **Aktuelle Probleme** (eine Karte pro aktivem Problem) - Mini-Verlauf aller Symptome

Tap auf jede Karte → eigener Detail-Screen mit großem Graph + Zeitraum-Umschalter (7/30/90/Alles).

#### Workouts-Detail-Hierarchie (drei Ebenen)

**Ebene 1:** `app/statistics/workouts.tsx`
- Liste aller Workouts (Beintag, Plyo, Volleyball etc.)
- Pro Workout: Anzahl gemacht (letzte 30 Tage), Streak, letztes Datum
- Plus Karte "Häufigkeit gesamt" (welche Sportart wann, als Heatmap oder Bar-Chart)
- Plus Karte "Streaks" (aktuelle und Rekord-Streaks)

**Ebene 2:** `app/statistics/workouts/[id].tsx`
- Detail-Screen pro Workout
- Karte oben: Häufigkeit/Streaks für DIESES Workout
- Liste der Übungen, die in diesem Workout vorkommen
- Tap auf eine Übung → Ebene 3

**Ebene 3:** `app/statistics/workouts/[id]/exercise/[exId].tsx`
- Großer Graph: Gewichts-/Reps-Entwicklung dieser Übung in DIESEM Workout
- Daten kommen aus `event_exercise_logs` gefiltert nach `workout_id` UND `exercise_id`
- Wenn das Workout gelöscht wird, sind diese Logs auch nicht mehr da (cascade)
- Anzeige: Liniengraph, X-Achse = Datum, Y-Achse = max Gewicht pro Session
- Zusätzlich: Liste aller Sessions mit Detail (Datum, alle Sätze)

### 4.5 Tab: Einstellungen (`app/(tabs)/settings.tsx`)

Eine Liste von Sektionen, jede führt zu einem Sub-Screen:

```
Trainings & Aktivitäten
  → Workouts verwalten          → app/settings/workouts.tsx
  → Externe Aktivitäten         → app/settings/activities.tsx  
  → Übungs-Katalog              → app/settings/exercises.tsx
  → Wochenplan                  → app/settings/schedule.tsx

Gesundheit
  → Probleme & Symptome         → app/settings/problems.tsx
  → Supplements                 → app/settings/supplements.tsx

Stats & Ziele
  → Tagesziele (Wasser/Schritte) → app/settings/goals.tsx

Benachrichtigungen
  → Push-Einstellungen           → app/settings/notifications.tsx

App
  → Profil & Logout
```

#### 4.5.1 Workouts verwalten (`app/settings/workouts.tsx`)

Liste deiner Workouts. Plus-Button oben rechts für neues Workout.

Pro Workout in der Liste: Name, Kategorie, Anzahl Übungen, Edit-Pfeil.

Tap → Workout-Edit-Screen:
- Name (Textfeld)
- Kategorie (Picker: training_strength/training_plyo/training_core/mobility/cardio/other)
- Ort (Textfeld, optional)
- Geschätzte Dauer (Number, optional)
- Beschreibung (Textfeld, optional)
- **Übungs-Liste** (mit Drag-Handle zum Umsortieren):
  - Pro Übung: Name + Soll-Vorgabe (Sätze × Reps · Gewicht/Zeit · Pause)
  - Edit-Button öffnet Sub-Modal mit allen Feldern
  - Delete-Button
- Plus-Button "Übung hinzufügen" → Bottom-Sheet:
  - Existierende Übung aus Katalog wählen (suchbare Liste)
  - ODER neue Übung anlegen (Name + Kategorie + Defaults)
- **Wochenplan-Sektion** (am Ende):
  - "An welchen Wochentagen findet dies statt?"
  - Wochentag-Toggle (Mo Di Mi Do Fr Sa So)
  - Pro angeklicktem Tag: Zeit-Picker
- "Speichern"-Button: erzeugt/aktualisiert Workout + Workout-Exercises + Weekly-Schedule-Einträge

**Wichtige Regel:** Beim Speichern werden alle zukünftigen `planned`-Events dieses Workouts neu generiert/aktualisiert. Bereits abgeschlossene/laufende Events bleiben unverändert.

#### 4.5.2 Externe Aktivitäten verwalten (`app/settings/activities.tsx`)

Liste der externen Aktivitäts-Typen (Volleyball, Joggen, Wandern, ...).

Pro Aktivität:
- Name
- Kategorie (Farbe)
- Default-Dauer (optional)
- Default-Ort (optional)
- Notiz-Template (optional)

Plus Wochenplan-Konfiguration: ob diese Aktivität fix im Wochenplan steht (z.B. Volleyball Di + Fr).

#### 4.5.3 Übungs-Katalog (`app/settings/exercises.tsx`)

CRUD-Liste aller Übungen.

Pro Übung:
- Name
- Kategorie (Pull/Push/Beine/Core/Mobility/...)
- Default-Einheit (reps/sec/min)
- Notes (Cues, Tipps)
- is_elbow_safe (Boolean)

Liste sortier/filterbar nach Kategorie.

#### 4.5.4 Wochenplan-Ansicht (`app/settings/schedule.tsx`)

7-Tage-Übersicht (Mo-So). Pro Tag: alle Workouts + externe Aktivitäten, die fix für diesen Tag konfiguriert sind, mit Zeit.

Tap auf einen Eintrag → führt zum Workout-/Aktivitäts-Edit.

Plus-Button pro Tag: füge Workout/Aktivität für diesen Tag hinzu (öffnet Picker, dann Zeit-Picker).

#### 4.5.5 Probleme verwalten (`app/settings/problems.tsx`)

Liste deiner Probleme (alle, auch gelöste). Plus-Button für neues Problem.

Pro Problem editierbar:
- Name (z.B. "Ellenbogen rechts")
- Beschreibung (optional, freier Text - z.B. "Cubital tunnel-area nerve irritation")
- Status (aktiv/gelöst)
- Check-in-Zeit (TimePicker, default 21:00)
- Check-in-Aktiv (Boolean - manchmal will man Check-ins pausieren ohne zu lösen)
- **Symptome-Liste:**
  - Pro Symptom: Name + Eingabe-Typ (Skala 0-10, Ja/Nein) + min/max der Skala
  - Plus-Button "Symptom hinzufügen"
  - Delete-Button pro Symptom
- "Speichern"

#### 4.5.6 Supplements verwalten (`app/settings/supplements.tsx`)

CRUD-Liste. Pro Supplement:
- Name (z.B. "Magnesium")
- Standard-Dosis (Text, z.B. "300-400 mg")
- Standard-Timing (Text, z.B. "abends")
- is_active (auf der Stats-Seite anzeigen oder nicht)
- Notiz (optional)

#### 4.5.7 Tagesziele (`app/settings/goals.tsx`)

Zwei Felder:
- Wasser-Tagesziel (ml, default 2500)
- Schritte-Tagesziel (default 8000)

#### 4.5.8 Push-Einstellungen (`app/settings/notifications.tsx`)

(Implementierung kommt in Phase 6, aber UI schon vorbereiten)

Liste:
- Ereignis-Reminder 1h vorher: Toggle
- Ereignis-Reminder zum Zeitpunkt: Toggle
- Problem-Check-in-Reminder: Toggle (mit Hinweis: Zeit wird pro Problem konfiguriert)
- Stats-Reminder (Schlaf morgens, Gewicht morgens, Wasser-Check abends): Toggle pro Stat
- Auto-Übertrag-Hinweis morgens ("3 Ereignisse von gestern übertragen"): Toggle

### 4.6 Workout-Session-Screen (`app/event/[id].tsx`)

Erreicht von Tag-Tab über Tap auf Workout-Ereignis. Reload des bestehenden Session-Screens, aber mit angepasstem Eingabe-Modell:

Header:
- Back-Pfeil
- Workout-Name (groß)
- Datum · Zeit · Geschätzte Dauer
- Wenn Long-Press auf Header: Optionen "Verschieben / Auslassen"

Body: Liste aller `workout_exercises`, geordnet nach `sort_order`.

Pro Übung als Sektion:
```
Kniebeuge
4 × 8 · 120s Pause
(Note: Alternative bei besetztem Rack: Step Downs)

Satz 1:  [Reps: 8]   [Gewicht: 80kg]    [Pause-Timer 120s] [✓]
Satz 2:  [Reps: 8]   [Gewicht: 80kg]                       [ ]
Satz 3:  [Reps: 8]   [Gewicht: 80kg]                       [ ]
Satz 4:  [Reps: 8]   [Gewicht: 80kg]                       [ ]

[Übung auslassen]
```

Eingabefelder:
- Werte vom letzten Mal sind als ausgegraute Defaults vorausgefüllt
- Tap auf Feld: kann editieren
- Bestätigen mit Häkchen-Button rechts → speichert Satz in `event_exercise_logs`
- Pause-Timer optional starten (kleiner Countdown unter dem Satz)

Welche Felder pro Übung relevant sind:
- Wenn `exercise.default_unit = 'reps'`: Felder = Reps + Gewicht (kg, optional)
- Wenn `exercise.default_unit = 'sec'`: Feld = Dauer (Sekunden)
- Wenn `exercise.default_unit = 'min'`: Feld = Dauer (Minuten)

"Übung auslassen": markiert alle nicht-geloggten Sätze als `skipped`, Übung wird gedämpft dargestellt.

Bottom-Button "Session abschließen":
- Falls nicht alle Sätze done: Bestätigungs-Modal "Trotzdem abschließen?"
- Setzt event.status = 'completed', completed_at = now()

### 4.7 External-Activity-Session-Screen (`app/event/[id].tsx` für externe Aktivitäten)

Einfacher als Workout:
- Header wie oben
- Body:
  - Dauer-Eingabe (z.B. Minuten, kann auch Timer-basiert sein)
  - Notiz-Textfeld
  - Optional: Anhang "Aktivität aus Health Connect" (in Phase 6)
- "Aktivität abschließen"

### 4.8 Login-Screen
Bleibt wie er ist.

---

## 5. Datenfluss & State

- Wie bisher: kein zentrales State-Management, Daten bei Screen-Focus neu laden via `useFocusEffect`
- Optimistic Updates für: Satz-Abhaken, Supplement-Checkbox, Wasser-Buttons. Bei Fehler revert + Toast.
- Auto-Übertrag-Logik wird im Root-Layout beim App-Start ausgelöst (einmal pro Tag)

---

## 6. Design / Theme

Bleibt Dark Mode aus dem ersten Briefing. Erweiterungen:

**Neue Kategorie-Farben für externe Aktivitäten:**
- Volleyball: bleibt `#3B82F6` (blau)
- Joggen/Cardio: `#EF4444` (rot)
- Wandern: `#84CC16` (lime)
- Andere/Sonstige: `#6B7280` (grau)

**Stats-Farben:**
- Schlaf: `#8B5CF6` (violett)
- Gewicht: `#F59E0B` (amber)
- Wasser: `#06B6D4` (cyan)
- Schritte: `#10B981` (grün)
- Supplements: `#EC4899` (pink)

Diese in `constants/colors.ts` ergänzen und in Tailwind-Custom-Colors einbauen.

---

## 7. Wichtige Logik-Details

### Auto-Übertrag von verpassten Events
SQL-Funktion `carry_over_unfinished_events()`:
- Findet alle Events mit `scheduled_date < current_date` und `status = 'planned'`
- Für jedes: setze status='moved_out', erzeuge neues Event für heute mit status='planned', `carried_over_from = alte_id`, gleicher Workout/Activity-Referenz

App ruft auf:
- Beim App-Start im Root-Layout
- Bei Pull-to-refresh auf der Tag-Seite

### Workout-Änderung → künftige Sessions
Wenn ein Workout im Edit-Screen gespeichert wird:
- Lösche alle `event_exercise_logs` für künftige `planned`-Events dieses Workouts? NEIN, schwierig. Stattdessen: Künftige `planned`-Events einfach via `workout_id` referenzieren und beim Öffnen die aktuellen `workout_exercises` laden. Heißt: keine Snapshot-Logik nötig.
- Snapshot existiert nur für abgeschlossene Events durch die geschriebenen `event_exercise_logs`.

### Workout löschen
Wenn ein Workout gelöscht wird:
- Alle künftigen `planned`-Events werden gelöscht (Cascade)
- Alle abgeschlossenen Events bleiben, aber zeigen "Workout gelöscht" im Detail
- Konsequenz: in der Statistik-Hierarchie wird das Workout nicht mehr in der Liste auftauchen. Logs sind in der DB noch da, aber nicht mehr über die Workout-Liste zugänglich.
- (User wurde gewarnt: "Daten gehen bei Workout-Löschung verloren" - das ist Tonis ausdrückliche Anforderung)

### Wochentag-Mapping (wichtig wegen Bug-Potenzial)
- DB: 0=Mo, 6=So
- JS Date.getDay(): 0=So, 6=Sa
- Helper in `lib/date-utils.ts`: `jsDayToDbDay(jsDay)` und umgekehrt
- ISO Wochenstart in date-fns: `startOfWeek(date, { weekStartsOn: 1 })`

### Probleme-Check-in vs. Spontan-Eintrag
Beide schreiben in `symptom_log_sessions` (ein Eintrag mit allen Symptomen eines Problems):
- `check_in_type = 'scheduled'` oder `'spontaneous'`
- `logged_at = now()` timestamptz
- Mehrere `symptom_log_values` referenzieren diese Session

---

## 8. Komponenten-Struktur

Erweitere bestehende Komponenten und füge neue hinzu:

```
components/
├── events/
│   ├── EventCard.tsx          # ersetzt SessionCard
│   ├── EventQuickMenu.tsx     # Long-Press-Menü
│   └── ExerciseLogItem.tsx    # ersetzt ExerciseItem (mit ausgegrauten Defaults)
├── problems/
│   ├── ProblemCard.tsx        # für Probleme-Hauptliste
│   ├── ProblemCheckInModal.tsx
│   └── SymptomTimeline.tsx    # Graph für Symptomverlauf
├── stats/
│   ├── SleepCard.tsx
│   ├── WeightCard.tsx
│   ├── WaterCard.tsx
│   ├── StepsCard.tsx
│   ├── SupplementsCard.tsx
│   └── pickers/...            # diverse Eingabe-Modals
├── statistics/
│   ├── OverviewCard.tsx       # generische Übersichtskarte mit Sparkline
│   └── DetailChart.tsx        # generischer großer Graph mit Zeitraum-Umschalter
├── settings/
│   ├── WorkoutEditor.tsx
│   ├── ExerciseEditor.tsx
│   ├── ProblemEditor.tsx
│   └── SupplementEditor.tsx
└── common/
    ├── DayPicker.tsx          # Wochentag-Auswahl (für Verschieben)
    ├── TimePicker.tsx         # konsistente Zeit-Eingabe
    └── RatingStars.tsx        # 5-Sterne für Schlaf
```

---

## 9. Was NICHT in Phase 1-5 bauen

- Push-Benachrichtigungen (Phase 6)
- Samsung Health / Health Connect (Phase 7)
- Korrelations-Analysen (z.B. "Schlaf vs Schmerz")
- Streak-Visualisierungen über mehrere Wochen mit Konfetti / fancy Animationen
- Export von Daten (CSV, Backup)
- Mehrere Benutzer
- Web-Version
- Spezielle Sounds für Pause-Timer

---

## 10. Code-Qualität (gleich wie vorher)

- TS strict, keine `any`s
- Funktionale Components mit Hooks
- Named Exports
- Komponenten <150 Zeilen idealerweise
- Kommentare auf Deutsch ok wo nötig
- Jeder Supabase-Call in try/catch, Fehler in Konsole + UI-Toast
- NativeWind statt inline styles

---

## 11. Bauphasen (verbindliche Reihenfolge)

**Wichtig:** Pro Phase einen funktionierenden Stand. Toni soll nach jeder Phase testen können.

### Phase 0: Datenmodell-Migration
- `05_schema_v2.sql` ausführen (separate Datei, siehe Anhang)
- Bestehende Daten in neues Modell migrieren
- Alte Tabellen droppen oder als `_legacy` umbenennen
- TypeScript-Types aktualisieren (manuell oder per `supabase gen types`)
- App startet wieder fehlerfrei mit altem UI-Stand auf neuem DB-Modell

### Phase 1: Tag-Tab überarbeiten
- Bestehender Heute-Screen wird zu Tag-Tab mit neuem Event-Modell
- Long-Press-Menü implementieren (verschieben/auslassen/abschließen ohne Tracking)
- Auto-Übertrag-Logik aktivieren
- Externe Aktivitäten anzeigen können
- Plus-Button für spontane Ereignisse

### Phase 2: Probleme-Tab + Symptom-Check-ins
- Neuer Tab "Probleme" einbauen (alten "Tracking"-Tab umbenennen/ersetzen)
- ProblemCard mit Symptomen + Mini-Verlauf
- Problem-Detail-Screen mit Verlaufsgraph
- Check-in-Modal
- Spontan-Eintrag-Modal
- Gelöste Probleme + Reaktivieren
- Konfigurations-Screen für Probleme

### Phase 3: Stats-Tab
- Neuer dedizierter Tab "Stats" mit allen 5 Sektionen
- Schlaf-Modal (mit allen Feldern + Sterne)
- Gewicht-Schnellbutton
- Wasser-Buttons mit Tagesziel-Progress
- Schritte-Eingabe
- Supplements-Checkboxen + Alle-abhaken-Logik
- Konfigurations-Screens (Supplements, Tagesziele)

### Phase 4: Statistik-Tab
- Hauptübersichtsseite mit Karten
- Detail-Screens mit großen Graphen (react-native-gifted-charts)
- Workouts-Hierarchie: Übersicht → Workout → Übung
- Zeitraum-Umschalter

### Phase 5: Einstellungen-Tab komplett
- Einstellungs-Hauptmenü
- Workouts-Verwaltung (CRUD)
- Externe-Aktivitäten-Verwaltung
- Übungs-Katalog
- Wochenplan-Ansicht
- (Probleme/Supplements/Goals/Notifications waren in Phasen 2/3 schon teilweise drin)
- Profil/Logout

### Phase 6: Push-Benachrichtigungen
- Expo-Notifications einrichten
- Konfigurations-Screen funktional machen
- Scheduling-Logik für Ereignisse, Check-ins, Stats-Reminders

### Phase 7: Health Connect Integration
- `react-native-health-connect` einbauen
- Schritte/Schlaf/Aktivitäten lesen
- Anhängen an externe Aktivitäten

---

## 12. Lieferung pro Phase

Nach jeder Phase:
- Kurze Zusammenfassung was funktioniert
- Liste was als nächstes ansteht
- Bewusste Annahmen, falls welche getroffen wurden
- README aktualisieren

---

## 13. Bekannte Risiken / Punkte zum Aufpassen

- **NativeWind v4 + Charts**: Falls Probleme mit Chart-Lib in NativeWind-Setup, ggf. Custom SVG-Komponenten bauen
- **Migration mit existierenden Daten**: vor dem Migrations-Script unbedingt Backup machen (Supabase: Database → Backups, oder manuelle SQL-Dumps)
- **Performance**: Bei langen Verlaufs-Daten (z.B. 90 Tage Symptom-Logs) ggf. Aggregations-Views in der DB anlegen statt im Frontend rechnen
- **Time-Zones**: Alle `timestamptz`-Werte in `Europe/Berlin` rechnen. Mitternachts-Wechsel kann sonst zu Off-by-one bei Auto-Übertrag führen
