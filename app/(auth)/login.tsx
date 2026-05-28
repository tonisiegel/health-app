import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/lib/auth';
import { colors } from '@/constants/colors';

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit() {
    if (!email.trim() || !password) {
      setError('Bitte Email und Passwort eingeben.');
      return;
    }
    setBusy(true);
    setError(null);
    const { error: err } = await signIn(email.trim(), password);
    if (err) setError(err);
    setBusy(false);
  }

  return (
    <SafeAreaView className="flex-1 bg-bg">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1"
      >
        <View className="flex-1 justify-center px-6">
          <Text className="mb-2 text-[28px] font-semibold text-text">HealthHub</Text>
          <Text className="mb-10 text-body text-text-secondary">Persönliche Gesundheits-App</Text>

          <View className="mb-4">
            <Text className="mb-2 text-small text-text-secondary">Email</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              placeholder="toni@example.com"
              placeholderTextColor={colors.textTertiary}
              className="rounded-2xl border-[0.5px] border-border bg-surface px-4 py-3 text-body text-text"
              editable={!busy}
            />
          </View>

          <View className="mb-2">
            <Text className="mb-2 text-small text-text-secondary">Passwort</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="••••••••"
              placeholderTextColor={colors.textTertiary}
              className="rounded-2xl border-[0.5px] border-border bg-surface px-4 py-3 text-body text-text"
              editable={!busy}
            />
          </View>

          {error ? (
            <Text className="mt-2 text-small text-danger">{error}</Text>
          ) : null}

          <TouchableOpacity
            onPress={handleSubmit}
            disabled={busy}
            activeOpacity={0.8}
            className="mt-6 items-center rounded-2xl bg-success px-4 py-4"
          >
            {busy ? (
              <ActivityIndicator color="#0F0F10" />
            ) : (
              <Text className="text-body font-semibold text-bg">Anmelden</Text>
            )}
          </TouchableOpacity>

          <Text className="mt-8 text-center text-caption text-text-tertiary">
            Account musst du im Supabase-Dashboard anlegen.
          </Text>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
