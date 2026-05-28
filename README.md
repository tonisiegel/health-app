# HealthHub

Persönliche Single-User Android-App für Tonis Gesundheits-Routinen (Training, Mobility, Symptome, Supplements, Schlaf). Daten liegen in Supabase.

## Stack

- Expo SDK 54 (managed) · React Native 0.81 · TypeScript strict
- Expo Router (file-based, Bottom Tabs)
- NativeWind v4 · Tailwind 3.4
- @supabase/supabase-js mit `expo-secure-store`-Persistenz
- `date-fns` + `date-fns-tz` (Europe/Berlin Locale)

## Setup auf einem neuen Rechner

```bash
npm install
cp .env.example .env
# .env mit echten Supabase-Werten füllen:
#   EXPO_PUBLIC_SUPABASE_URL=https://<projekt>.supabase.co
#   EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon-key>

npm run android   # Android-Emulator oder verbundenes Gerät
# oder
npm start         # Metro, dann Expo Go scannen
```

Voraussetzungen: Node 20+, Android Studio (für Emulator) oder physisches Android-Gerät mit Expo Go.

## Projektstruktur

```
app/
├── _layout.tsx              Root-Layout, Auth-Gate, ruft generate_sessions
├── (auth)/
│   ├── _layout.tsx
│   └── login.tsx            Email/Passwort, Session in SecureStore
├── (tabs)/
│   ├── _layout.tsx          Bottom Tabs
│   ├── index.tsx            Heute
│   ├── plan.tsx             Wochenplan + Wochen-Navigation
│   └── tracking.tsx         Symptome · Supplements · Schlaf
└── session/
    └── [id].tsx             Session-Detail mit Sätze-Tracking

components/
├── SessionCard.tsx          Karte für eine Session (Heute)
├── WeekRow.tsx              Tageszeile im Wochenplan (expandierbar)
├── ExerciseItem.tsx         Übung + Sätze-Grid + Longpress-Log + Alternativen
├── SymptomLogger.tsx        Bottom-Sheet
└── SupplementLogger.tsx     Bottom-Sheet

lib/
├── supabase.ts              Supabase-Client mit SecureStore-Adapter
├── auth.tsx                 AuthProvider + useAuth
├── types.ts                 DB-Row-Types
└── date-utils.ts            Berlin-Zeitzone-Helpers, KW, day_of_week-Mapping

constants/
└── colors.ts                Dark-Theme-Palette + Kategorie-Farben
```

## Konventionen

- Daten-Reload bei Screen-Focus via `useFocusEffect`
- Optimistische Updates für Supplement-Toggle (Symptom/Sätze sind ein Tap)
- Fehler über `Alert.alert`, Erfolg subtil oder gar nicht
- DB-Datum (`YYYY-MM-DD`) wird mit `parseDbDate` → Berlin lokalisiert
- Wochenplan-`day_of_week` (0=Mo, 6=So) ≠ JS `getDay()` (0=So); Helper in `date-utils.ts`

## Was bewusst NICHT drin ist

- Onboarding, Sign-Up, Passwort-Reset (Account legt Toni im Supabase-Dashboard an)
- Settings, Charts, Statistiken
- Notifications, Offline-Modus, Sync-Indikatoren
- iOS-Build (nur Android)
- Mehrsprachigkeit (alles auf Deutsch)

## DB-Voraussetzungen

Folgendes muss in Supabase existieren (siehe `docs/briefing.md` Anhang A):

- Tabellen: `routines`, `exercises`, `routine_items`, `weekly_schedule`, `sessions`, `session_logs`, `symptom_types`, `symptom_logs`, `supplements`, `supplement_logs`, `sleep_logs`
- Views: `v_today_sessions`, `v_current_week_sessions`
- RPC-Funktion: `generate_sessions(days_ahead int)`
- Mindestens ein Auth-User mit Email/Passwort
- RLS-Policies, die dem eingeloggten User Zugriff geben (sonst kommt nichts zurück)

## Re-Generate Types aus Supabase (optional)

```bash
npx supabase gen types typescript --project-id xqruwdefdveygmftdkym > lib/types.generated.ts
```

Aktuell sind die Types in `lib/types.ts` von Hand gepflegt — der `createClient`-Aufruf bleibt **untypisiert**, weil das `Database`-Generic von supabase-js eine bestimmte Form erwartet (Relationships-Arrays etc.). Wenn du dauerhaft volle Typsicherheit willst, generierte Datei einbinden und `createClient<Database>` benutzen.
