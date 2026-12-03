import { useEffect, useRef, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View, type TextInputInstance } from 'react-native';
import { ActionButton } from '../components/ActionButton';
import { auth, lastEmailKey } from '../services/auth';
import { colors, typography } from '../theme';

export function LoginScreen() {
  const [mode, setMode] = useState<'login' | 'signup' | 'reset' | 'verify'>('login');
  const [notice, setNotice] = useState('');
  const edited = useRef(false);
  useEffect(() => {
    let mounted = true;
    SecureStore.getItemAsync(lastEmailKey).then(saved => {
      if (mounted && saved && !edited.current) setEmail(saved);
    }).catch(() => {});
    return () => { mounted = false; };
  }, []);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const sending = useRef(false);
  const emailInput = useRef<TextInputInstance>(null);
  const passwordInput = useRef<TextInputInstance>(null);

  function switchMode(next: typeof mode) {
    setMode(next);
    setNotice('');
    setError('');
    setPassword('');
    setVisible(false);
  }

  async function submit() {
    if (sending.current) return;
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError('Escribe un correo electrónico válido.');
      emailInput.current?.focus();
      return;
    }
    if ((mode === 'login' || mode === 'signup') && !password) {
      setError('Escribe tu contraseña.');
      passwordInput.current?.focus();
      return;
    }
    if (mode === 'signup' && password.length < 8) {
      setError('Usa al menos ocho caracteres para tu contraseña.');
      return;
    }
    Keyboard.dismiss();
    if (!auth) {
      setError('El servicio de acceso aún está pendiente de configuración.');
      return;
    }
    sending.current = true;
    setLoading(true);
    setError('');
    setNotice('');
    try {
      if (mode === 'verify') {
        const result = await auth.resend({ type: 'signup', email: address });
        if (result.error?.status === 429) {
          setError('Espera un momento antes de pedir otro enlace.');
        } else if (result.error) {
          throw result.error;
        } else {
          setNotice('Si el correo está pendiente de verificar, recibirás un enlace. Revisa también el correo no deseado.');
        }
        return;
      }
      if (mode === 'reset') {
        const result = await auth.resetPasswordForEmail(address);
        if (result.error) throw result.error;
        setNotice('Si hay una cuenta asociada, recibirás un enlace para elegir una nueva contraseña.');
        return;
      }
      if (mode === 'signup') {
        const result = await auth.signUp({ email: address, password });
        if (result.error) throw result.error;
        if (!result.data.session) {
          switchMode('verify');
          setNotice('Revisa tu correo y abre el enlace de confirmación. Después, vuelve a iniciar sesión.');
        }
        return;
      }
      const result = await auth.signInWithPassword({ email: address, password });
      if (result.error?.code === 'email_not_confirmed') {
        switchMode('verify');
        setNotice('Tu correo está pendiente de confirmar. Abre el enlace que recibiste o solicita otro.');
        return;
      }
      if (result.error) {
        setError(result.error.code === 'invalid_credentials'
          ? 'Revisa el correo y la contraseña.'
          : 'No se pudo iniciar sesión. Inténtalo de nuevo.');
      }
    } catch {
      setError(mode === 'verify' ? 'No se pudo solicitar otro enlace. Inténtalo más tarde.'
        : mode === 'reset' ? 'No se pudo solicitar el correo. Inténtalo más tarde.'
        : mode === 'signup' ? 'No se pudo completar el registro. Revisa los datos e inténtalo más tarde.'
        : 'Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      sending.current = false;
      setLoading(false);
    }
  }

  const emailOnly = mode === 'reset' || mode === 'verify';

  return (
    <View style={styles.form}>
      <Text accessibilityRole="header" style={typography.title}>{mode === 'login' ? 'Iniciar sesión' : mode === 'signup' ? 'Crear cuenta' : mode === 'verify' ? 'Verifica tu correo' : 'Recuperar contraseña'}</Text>
      <Text style={[typography.body, styles.description]}>{mode === 'verify' ? 'Puedes solicitar un nuevo enlace de confirmación.' : mode === 'reset' ? 'Escribe tu correo para solicitar el enlace de restablecimiento.' : mode === 'signup' ? 'Regístrate con tu correo y una contraseña de al menos ocho caracteres.' : 'Usa el correo asociado a tu cuenta.'}</Text>
      <Text style={typography.label}>Correo electrónico</Text>
      <TextInput ref={emailInput} accessibilityLabel="Correo electrónico" autoComplete="email"
        autoCapitalize="none" autoCorrect={false} keyboardType="email-address" returnKeyType={emailOnly ? 'send' : 'next'}
        placeholder="nombre@ejemplo.com" placeholderTextColor={colors.muted}
        value={email} onChangeText={value => { edited.current = true; setEmail(value); setError(''); setNotice(''); }}
        editable={!loading} onFocus={() => setFocused('email')} onBlur={() => setFocused('')}
        onSubmitEditing={() => emailOnly ? submit() : passwordInput.current?.focus()}
        style={[styles.field, styles.email, focused === 'email' && styles.focused]} />
      {!emailOnly && <><Text style={typography.label}>Contraseña</Text>
      <View style={[styles.field, styles.passwordRow, focused === 'password' && styles.focused]}>
        <TextInput ref={passwordInput} accessibilityLabel="Contraseña" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          secureTextEntry={!visible} autoCorrect={false} autoCapitalize="none" returnKeyType="go"
          value={password} onChangeText={value => { setPassword(value); setError(''); }}
          editable={!loading} onFocus={() => setFocused('password')} onBlur={() => setFocused('')}
          onSubmitEditing={submit} style={styles.password} />
        <Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          onPress={() => setVisible(!visible)} style={styles.toggle}>
          <Text style={styles.toggleText}>{visible ? 'Ocultar' : 'Mostrar'}</Text>
        </Pressable>
      </View></>}
      {error ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[typography.error, styles.feedback]}>{error}</Text> : null}
      {notice ? <Text accessibilityLiveRegion="polite" style={[typography.body, styles.feedback]}>{notice}</Text> : null}
      <View style={styles.action}><ActionButton label={mode === 'login' ? 'Entrar' : mode === 'reset' ? 'Enviar enlace' : mode === 'verify' ? 'Reenviar enlace' : 'Crear cuenta'} loading={loading} onPress={submit} /></View>
      {mode === 'login' && <Pressable accessibilityRole="button" disabled={loading} style={styles.toggle} onPress={() => switchMode('verify')}>
        <Text style={styles.toggleText}>Reenviar confirmación de correo</Text>
      </Pressable>}
      {mode === 'login' && <Pressable accessibilityRole="button" disabled={loading} style={styles.toggle} onPress={() => switchMode('reset')}>
        <Text style={styles.toggleText}>Olvidé mi contraseña</Text>
      </Pressable>}
      <Pressable accessibilityRole="button" disabled={loading} style={styles.toggle} onPress={() => switchMode(mode === 'login' ? 'signup' : 'login')}>
        <Text style={styles.toggleText}>{mode === 'login' ? 'Crear una cuenta' : 'Volver a iniciar sesión'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { width: '100%' },
  description: { marginTop: 8, marginBottom: 34 },
  field: { marginTop: 8, borderWidth: 1, borderColor: colors.line, borderRadius: 6, minHeight: 54 },
  email: { paddingHorizontal: 14, paddingVertical: 12, marginBottom: 22, fontSize: 16, color: colors.ink },
  focused: { borderColor: colors.accent },
  passwordRow: { flexDirection: 'row', alignItems: 'center' },
  password: { flex: 1, minHeight: 52, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: colors.ink },
  toggle: { minHeight: 48, paddingHorizontal: 14, justifyContent: 'center' },
  toggleText: { fontSize: 14, fontWeight: '600', color: colors.muted },
  feedback: { marginTop: 12 },
  action: { marginTop: 26 },
});
