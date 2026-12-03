import { useEffect, useState } from 'react';
import { AppState, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import type { Session } from '@supabase/supabase-js';
import { LoginScreen } from './src/screens/LoginScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { MapScreen } from './src/features/map/MapScreen';
import { auth, lastEmailKey } from './src/services/auth';
import * as SecureStore from 'expo-secure-store';
import { colors } from './src/theme';

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [accountOpen, setAccountOpen] = useState(false);
  useEffect(() => {
    if (!auth) return;
    const client = auth;
    const { data } = client.onAuthStateChange((event, current) => {
      setSession(current?.user.id && current.access_token ? current : null);
      if (event === 'SIGNED_IN' && current?.user.email) {
        void SecureStore.setItemAsync(lastEmailKey, current.user.email).catch(() => {});
      }
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') setAccountOpen(false);
    });
    function refresh(state: string) {
      if (state === 'active') void client.startAutoRefresh();
      else void client.stopAutoRefresh();
    }
    if (AppState.currentState) refresh(AppState.currentState);
    const listener = AppState.addEventListener('change', refresh);
    return () => {
      listener.remove();
      data.subscription.unsubscribe();
      void client.stopAutoRefresh();
    };
  }, []);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.page}>
        <StatusBar barStyle="dark-content" />
        <MapScreen userId={session?.user.id} checkingSession={session === undefined}
          onAccount={() => setAccountOpen(true)} />
        <Modal visible={accountOpen} animationType="slide" onRequestClose={() => setAccountOpen(false)}>
          <SafeAreaView style={styles.page}>
            <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
              <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
                <View style={styles.frame}>
                  <View style={styles.header}>
                    <Pressable accessibilityRole="button" onPress={() => setAccountOpen(false)} style={styles.back}>
                      <Text style={styles.backText}>Volver al mapa</Text>
                    </Pressable>
                  </View>
                  <View style={styles.content}>
                    {session === undefined ? <Text>Comprobando sesión…</Text>
                      : session ? <HomeScreen email={session.user.email} /> : <LoginScreen />}
                  </View>
                </View>
              </ScrollView>
            </KeyboardAvoidingView>
          </SafeAreaView>
        </Modal>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.paper },
  scroll: { flexGrow: 1, paddingHorizontal: 26, alignItems: 'center' },
  frame: { width: '100%', maxWidth: 460, flexGrow: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 22, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  back: { minHeight: 48, justifyContent: 'center' },
  backText: { color: colors.ink, fontSize: 16, fontWeight: '500' },
  content: { flexGrow: 1, justifyContent: 'center', paddingTop: 36, paddingBottom: 64 },
});
