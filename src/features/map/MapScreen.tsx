import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView from 'react-native-maps';
import { colors } from '../../theme';
import type { TripLeg } from '../../services/transit';
import { TransitMap } from './TransitMap';
import { TripPlanner } from '../trip/TripPlanner';
import type { Destination } from '../trip/destinations';

type Props = { userId?: string; checkingSession: boolean; onAccount: () => void };

export function MapScreen({ userId, checkingSession, onAccount }: Props) {
  const [availableHeight, setAvailableHeight] = useState(0);
  const [trip, setTrip] = useState<TripLeg[] | null>(null);
  const map = useRef<MapView>(null);
  const [destination, setDestination] = useState<Destination | null>(null);

  useEffect(() => {
    setTrip(null);
    setDestination(null);
  }, [userId]);

  function showDestination(place: Destination | null) {
    setDestination(place);
    if (place?.coordinate && !trip) {
      map.current?.animateToRegion({ ...place.coordinate, latitudeDelta: 0.018, longitudeDelta: 0.018 }, 350);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.page} onLayout={event => setAvailableHeight(event.nativeEvent.layout.height)}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>Bogotá</Text>
          <Pressable accessibilityRole="button" onPress={onAccount} disabled={checkingSession} style={styles.control}>
            <Text style={styles.link}>{checkingSession ? 'Comprobando sesión…' : userId ? 'Mi cuenta' : 'Iniciar sesión'}</Text>
          </Pressable>
        </View>
        <TransitMap mapRef={map} destination={userId ? destination : null} trip={userId ? trip : null} onEndTrip={() => { setTrip(null); setDestination(null); }} />
        {userId ? (
          <TripPlanner key={userId} userId={userId} availableHeight={availableHeight}
            onDestination={showDestination} onStartTrip={setTrip} />
        ) : (
          <View style={styles.locked}>
            <Text accessibilityRole="header" style={styles.link}>Planea tu viaje</Text>
            {checkingSession ? <Text style={styles.note}>Comprobando tu sesión…</Text> : (
              <Pressable accessibilityRole="button" onPress={onAccount} style={styles.guestButton}>
                <Text style={styles.link}>Inicia sesión para planear tu viaje</Text>
              </Pressable>
            )}
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.paper },
  header: { paddingHorizontal: 18, paddingVertical: 6, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: colors.ink, fontSize: 28, letterSpacing: -1, fontWeight: '600' },
  control: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 12 },
  locked: { paddingHorizontal: 18, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  note: { color: colors.muted, marginTop: 8 },
  guestButton: { minHeight: 44, justifyContent: 'center' },
  link: { color: colors.ink, fontSize: 16, fontWeight: '500' },
});
