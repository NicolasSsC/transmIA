import { useState } from 'react';
import { Text, View } from 'react-native';
import { ActionButton } from '../components/ActionButton';
import { auth } from '../services/auth';
import { typography } from '../theme';

export function HomeScreen({ email }: { email?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function signOut() {
    if (!auth || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await auth.signOut({ scope: 'local' });
      if (result.error) throw result.error;
    } catch {
      setError('No se pudo cerrar la sesión. Vuelve a intentarlo.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: 18 }}>
      <Text accessibilityRole="header" style={typography.title}>Mi cuenta</Text>
      <Text style={typography.body}>{email}</Text>
      {error ? <Text accessibilityRole="alert" style={typography.error}>{error}</Text> : null}
      <ActionButton label="Cerrar sesión" onPress={signOut} loading={busy} />
    </View>
  );
}
