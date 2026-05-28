import { View, Text, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useAuth } from '@/lib/auth';
import { colors } from '@/constants/colors';

interface Row {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  href: Href;
}

interface Section {
  title: string;
  rows: Row[];
}

const SECTIONS: Section[] = [
  {
    title: 'Trainings & Aktivitäten',
    rows: [
      { icon: 'barbell-outline', label: 'Workouts verwalten', href: '/settings/workouts' as Href },
      { icon: 'walk-outline', label: 'Externe Aktivitäten', href: '/settings/activities' as Href },
      { icon: 'list-outline', label: 'Übungs-Katalog', href: '/settings/exercises' as Href },
      { icon: 'calendar-outline', label: 'Wochenplan', href: '/settings/schedule' as Href },
    ],
  },
  {
    title: 'Gesundheit',
    rows: [
      { icon: 'medkit-outline', label: 'Probleme & Symptome', href: '/settings/problems' as Href },
      { icon: 'flask-outline', label: 'Supplements', href: '/settings/supplements' as Href },
    ],
  },
  {
    title: 'Stats & Ziele',
    rows: [{ icon: 'options-outline', label: 'Tagesziele', href: '/settings/goals' as Href }],
  },
  {
    title: 'Benachrichtigungen',
    rows: [
      { icon: 'notifications-outline', label: 'Push-Einstellungen', href: '/settings/notifications' as Href },
    ],
  },
];

export default function SettingsScreen() {
  const router = useRouter();
  const { session, signOut } = useAuth();

  async function logout() {
    const confirm = await new Promise<boolean>((resolve) => {
      Alert.alert('Abmelden?', 'Du wirst aus dem Account ausgeloggt.', [
        { text: 'Abbrechen', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Abmelden', style: 'destructive', onPress: () => resolve(true) },
      ]);
    });
    if (confirm) await signOut();
  }

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-bg">
      <View className="px-5 pb-3 pt-2">
        <Text className="text-small text-text-secondary">Konfiguration</Text>
        <Text className="mt-0.5 text-heading-lg font-semibold text-text">Einstellungen</Text>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32, paddingTop: 8 }}>
        {SECTIONS.map((section) => (
          <View key={section.title} className="mb-5">
            <Text className="mb-2 text-small text-text-secondary">{section.title}</Text>
            <View className="overflow-hidden rounded-2xl border-[0.5px] border-border bg-surface">
              {section.rows.map((row, i) => (
                <TouchableOpacity
                  key={row.label}
                  activeOpacity={0.7}
                  onPress={() => router.push(row.href)}
                  className={`flex-row items-center px-4 py-3.5 ${i > 0 ? 'border-t-[0.5px] border-border' : ''}`}
                >
                  <Ionicons name={row.icon} size={20} color={colors.textSecondary} />
                  <Text className="ml-3 flex-1 text-body text-text">{row.label}</Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ))}

        <View className="mb-5">
          <Text className="mb-2 text-small text-text-secondary">App</Text>
          <View className="overflow-hidden rounded-2xl border-[0.5px] border-border bg-surface">
            <View className="flex-row items-center px-4 py-3.5">
              <Ionicons name="person-outline" size={20} color={colors.textSecondary} />
              <View className="ml-3 flex-1">
                <Text className="text-body text-text">Angemeldet als</Text>
                <Text className="text-caption text-text-tertiary">
                  {session?.user?.email ?? 'unbekannt'}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={logout}
              className="flex-row items-center border-t-[0.5px] border-border px-4 py-3.5"
            >
              <Ionicons name="log-out-outline" size={20} color={colors.danger} />
              <Text className="ml-3 flex-1 text-body text-danger">Abmelden</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
