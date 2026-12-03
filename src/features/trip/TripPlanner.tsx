import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Animated, Easing, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors } from '../../theme';
import { auth } from '../../services/auth';
import { followUpChoice, isStreetAddress, loadStations, stationMatches, type Destination } from './destinations';

import type { TripLeg } from '../../services/transit';

type Turn = { question: string; answer: string; place?: Destination; choices?: Destination[]; itinerary?: TripLeg[] };
type Props = { userId: string; availableHeight: number; onDestination: (place: Destination | null) => void; onStartTrip: (legs: TripLeg[]) => void };

export function TripPlanner({ userId, availableHeight, onDestination, onStartTrip }: Props) {
  const [draft, setDraft] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [visibleCharacters, setVisibleCharacters] = useState(0);
  const [pendingQuestion, setPendingQuestion] = useState('');
  const [expanded, setExpanded] = useState(false);
  const sending = useRef(false);
  const revealing = useRef(false);
  const history = useRef<ComponentRef<typeof ScrollView>>(null);
  const progress = useRef(new Animated.Value(0)).current;
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const editingTrip = useRef(false);
  const request = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; request.current?.abort(); };
  }, []);
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => {
      if (input.current?.isFocused()) {
        editingTrip.current = true;
        setExpanded(true);
      }
    });
    const hidden = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => {
      if (editingTrip.current) {
        editingTrip.current = false;
        if (!sending.current && !revealing.current) setExpanded(false);
      }
    });
    return () => { shown.remove(); hidden.remove(); };
  }, []);
  useEffect(() => {
    const transition = Animated.timing(progress, {
      toValue: expanded ? 1 : 0,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    transition.start();
    return () => transition.stop();
  }, [expanded, progress]);
  const panelHeight = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [120, Math.max(120, availableHeight / 2)],
  });
  const latest = turns[turns.length - 1];
  const typing = !!latest && visibleCharacters < latest.answer.length;
  revealing.current = typing;
  const unavailable = busy || typing;

  useEffect(() => {
    if (!latest?.answer) return;
    const timer = setInterval(() => {
      setVisibleCharacters(count => {
        const next = Math.min(count + 3, latest.answer.length);
        if (next === latest.answer.length) clearInterval(timer);
        return next;
      });
    }, 20);
    return () => clearInterval(timer);
  }, [latest]);

  function respond(turn: Turn) {
    if (!mounted.current) return;
    setVisibleCharacters(0);
    setPendingQuestion('');
    setTurns(previous => [...previous, turn]);
    if (turn.place) onDestination(turn.place);
  }

  async function send(message = draft, chosen?: Destination) {
    const question = message.trim();
    if (!question || sending.current || typing) return;
    sending.current = true;
    setBusy(true);
    setPendingQuestion(question);
    setDraft('');
    setExpanded(true);
    editingTrip.current = false;
    Keyboard.dismiss();
    try {
      const selected = chosen ?? followUpChoice(question, latest?.choices ?? []);
      if (selected) {
        respond({ question, answer: `Marqué ${selected.name} en el mapa.`, place: selected });
        return;
      }
      const { data, error } = await auth.getSession();
      if (!mounted.current) return;
      if (error || !data.session?.access_token || data.session.user.id !== userId) {
        respond({ question, answer: 'Tu sesión no está disponible. Vuelve a iniciar sesión.' });
        return;
      }
      const controller = new AbortController();
      request.current = controller;
      const timer = setTimeout(() => controller.abort(), 24000);
      let guidance: { answer: string; destination: string; itinerary?: TripLeg[] };
      try {
        const response = await fetch('https://orientacion-bogota-production.up.railway.app/chat', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + data.session.access_token },
          body: JSON.stringify({ question, previous: turns.slice(-20).map(({ question, answer }) => ({ question, answer })) }),
          signal: controller.signal,
        });
        if (response.status === 401) {
          respond({ question, answer: 'Tu sesión ya no es válida. Vuelve a iniciar sesión.' });
          return;
        }
        if (response.status === 429) {
          respond({ question, answer: 'Se alcanzó el límite temporal de consultas. Inténtalo más tarde.' });
          return;
        }
        if (!response.ok) throw new Error('unavailable');
        guidance = await response.json();
        if (typeof guidance.answer !== 'string' || typeof guidance.destination !== 'string') throw new Error('invalid response');
      } finally { clearTimeout(timer); request.current = null; }
      if (!mounted.current) return;
      const legs = guidance.itinerary;
      if (legs?.length && legs.every(leg => leg.routeId && leg.stops?.length >= 2)) {
        const lastLeg = legs[legs.length - 1];
        const stop = lastLeg.stops[lastLeg.stops.length - 1];
        respond({ question, answer: guidance.answer, itinerary: legs, place: { name: stop.name, coordinate: stop } });
        return;
      }
      const text = guidance.destination;
      if (!text) {
        respond({ question, answer: guidance.answer });
        return;
      }
      let place: Destination | undefined;
      if (!isStreetAddress(text)) {
        let stations: Destination[] = [];
        try { stations = await loadStations(); } catch { /* Keep the named destination for directions. */ }
        const matches = stationMatches(text, stations);
        if (matches.length > 1) {
          const answer = matches.length > 4
            ? 'Hay varias coincidencias. ¿Es alguna de estas o puedes precisar el nombre?'
            : 'Encontré varias estaciones. ¿A cuál quieres ir?';
          respond({ question, answer, choices: matches.slice(0, 4) });
          return;
        }
        place = matches[0];
      }
      respond({ question, answer: guidance.answer, place: place ?? { name: text } });
    } catch {
      respond({ question, answer: 'No pude conectar con el asistente. Vuelve a intentarlo en un momento.' });
    } finally {
      sending.current = false;
      if (mounted.current) setBusy(false);
    }
  }


  return (
    <Animated.View style={[styles.panel, { height: panelHeight }]}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={styles.title}>Planea tu viaje</Text>
        {(expanded || busy || turns.length > 0) && <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
          onPress={() => { editingTrip.current = false; if (expanded) Keyboard.dismiss(); setExpanded(!expanded); }} style={styles.textButton}>
          <Text style={styles.secondary}>{expanded ? 'Ocultar chat' : 'Ver chat'}</Text>
        </Pressable>}
      </View>
      <View style={styles.composer}>
        <TextInput ref={input} accessibilityLabel="Mensaje para planear tu viaje" value={draft} onChangeText={setDraft}
          maxLength={200} placeholder={latest?.choices && expanded ? 'Responde o precisa el nombre…' : '¿A dónde quieres ir?'}
          placeholderTextColor={colors.muted} style={styles.input} returnKeyType="send"
          onSubmitEditing={() => send()} onFocus={() => { editingTrip.current = true; setExpanded(true); }} />
        <Pressable accessibilityRole="button" accessibilityLabel="Enviar mensaje"
          accessibilityState={{ disabled: unavailable || !draft.trim(), busy: unavailable }} disabled={unavailable || !draft.trim()}
          onPress={() => send()} style={[styles.send, !draft.trim() && !busy && styles.inactive]}>
          {unavailable ? <ActivityIndicator color={colors.paper} /> : <Text style={styles.sendText}>Enviar</Text>}
        </Pressable>
      </View>
      {busy && expanded && <Text accessibilityLiveRegion="polite" style={styles.secondary}>Buscando una respuesta…</Text>}
      {(turns.length > 0 || pendingQuestion) &&
        <ScrollView ref={history} style={{ flex: 1, display: expanded ? 'flex' : 'none' }}
          keyboardShouldPersistTaps="handled" contentContainerStyle={styles.history}
          onContentSizeChange={() => history.current?.scrollToEnd({ animated: false })}>
          {turns.map((turn, i) => (
            <View key={i} style={styles.exchange}>
              <Text style={styles.question}>{turn.question}</Text>
              <Text style={styles.answer}>{turn === latest ? turn.answer.slice(0, visibleCharacters) : turn.answer}</Text>
              {turn === latest && !typing && turn.choices?.map((choice, index) => (
                <Pressable key={index} accessibilityRole="button" disabled={unavailable} style={styles.choice}
                  onPress={() => send(choice.name, choice)}>
                  <Text style={styles.actionLabel}>{index + 1}. {choice.name}{choice.corridor ? ' · ' + choice.corridor : ''}</Text>
                </Pressable>
              ))}
              {turn === latest && !typing && !busy && turn.itinerary && (
                <Pressable accessibilityRole="button" style={styles.choice} onPress={() => {
                  editingTrip.current = false;
                  Keyboard.dismiss();
                  setExpanded(false);
                  onStartTrip(turn.itinerary!);
                }}>
                  <Text style={styles.actionLabel}>Comenzar viaje</Text>
                </Pressable>
              )}
            </View>
          ))}
          {!!pendingQuestion && <Text style={styles.question}>{pendingQuestion}</Text>}
        </ScrollView>}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: '#FFFFFF', overflow: 'hidden', paddingHorizontal: 16, paddingBottom: 10, paddingTop: 7, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line, gap: 6 },
  heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 36 },
  title: { fontSize: 22, fontWeight: '600', letterSpacing: -0.6, color: colors.ink },
  textButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  secondary: { color: colors.muted, fontSize: 14 },
  history: { paddingVertical: 4, gap: 14 },
  exchange: { gap: 6 },
  question: { alignSelf: 'flex-end', maxWidth: '90%', borderRadius: 12, overflow: 'hidden', backgroundColor: '#E9E9E1', paddingVertical: 7, paddingHorizontal: 12, fontSize: 15, color: colors.ink },
  answer: { color: colors.ink, fontSize: 15, lineHeight: 21 },
  choice: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  actionLabel: { fontWeight: '600', fontSize: 15, color: colors.accent },
  composer: { flexDirection: 'row', alignItems: 'center', padding: 4, borderWidth: 1, borderColor: colors.line, borderRadius: 15 },
  input: { flex: 1, minHeight: 46, paddingHorizontal: 10, color: colors.ink, fontSize: 16 },
  send: { minHeight: 44, minWidth: 65, paddingHorizontal: 10, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.ink, borderRadius: 11 },
  inactive: { backgroundColor: colors.muted },
  sendText: { fontSize: 15, fontWeight: '600', color: colors.paper },
});
