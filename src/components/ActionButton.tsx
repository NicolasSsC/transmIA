import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { colors } from '../theme';

type Props = { label: string; onPress: () => void; loading?: boolean };

export function ActionButton({ label, onPress, loading = false }: Props) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ disabled: loading, busy: loading }}
      disabled={loading} onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      {loading ? <ActivityIndicator color={colors.paper} /> : <Text style={styles.text}>{label}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 54, borderRadius: 6, backgroundColor: colors.ink, justifyContent: 'center', alignItems: 'center', padding: 14 },
  pressed: { backgroundColor: '#41453C' },
  text: { color: colors.paper, fontWeight: '600', fontSize: 16 },
});
