import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useFocusEffect, useRouter, Stack } from 'expo-router';
import { supabase } from '@/lib/supabase';
import type { UserSettings } from '@/lib/types';
import { colors } from '@/constants/colors';

export default function GoalsSettingsScreen() {
  const router = useRouter();
  const [water, setWater] = useState('2500');
  const [steps, setSteps] = useState('8000');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('user_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();
    if (error) {
      Alert.alert('Fehler', error.message);
      return;
    }
    const s = data as UserSettings | null;
    if (s) {
      setWater(s.water_goal_ml.toString());
      setSteps(s.steps_goal.toString());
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

  // Beim Mount sicherstellen, dass user_settings-Zeile existiert.
  useEffect(() => {
    supabase
      .from('user_settings')
      .upsert({ id: 1 }, { onConflict: 'id' })
      .then(({ error }) => {
        if (error) console.warn('user_settings upsert:', error.message);
      });
  }, []);

  async function save() {
    const waterNum = Math.max(0, Math.round(Number(water) || 0));
    const stepsNum = Math.max(0, Math.round(Number(steps) || 0));
    setSaving(true);
    const { error } = await supabase
      .from('user_settings')
      .update({
        water_goal_ml: waterNum,
        steps_goal: stepsNum,
        updated_at: new Date().toISOString(),
      })
      .eq('id', 1);
    setSaving(false);
    if (error) {
      Alert.alert('Fehler', error.message);
      return;
    }
    router.back();
  }

  return (
    <View className="flex-1 bg-bg">
      <Stack.Screen
        options={{
          headerBackTitle: '',
          headerTitle: 'Tagesziele',
          headerStyle: { backgroundColor: colors.bg },
          headerShadowVisible: false,
          headerTintColor: colors.text,
        }}
      />

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.text} />
        </View>
      ) : (
        <View className="flex-1 p-5">
          <Text className="mb-1 text-small text-text-secondary">Wasser pro Tag (ml)</Text>
          <TextInput
            value={water}
            onChangeText={setWater}
            keyboardType="numeric"
            className="mb-5 rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
          />

          <Text className="mb-1 text-small text-text-secondary">Schritte pro Tag</Text>
          <TextInput
            value={steps}
            onChangeText={setSteps}
            keyboardType="numeric"
            className="mb-6 rounded-xl border-[0.5px] border-border bg-surface px-3 py-2 text-body text-text"
          />

          <TouchableOpacity
            onPress={save}
            disabled={saving}
            activeOpacity={0.8}
            className={`items-center rounded-2xl px-4 py-4 ${saving ? 'bg-surface' : 'bg-success'}`}
          >
            {saving ? (
              <ActivityIndicator color={colors.bg} />
            ) : (
              <Text className="text-body font-semibold text-bg">Speichern</Text>
            )}
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}
