import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { colors } from '../../theme';
import { bogotaRegion } from './bogota';
import { TripPlanner } from '../trip/TripPlanner';
import type { Destination } from '../trip/destinations';

type Props = { signedIn: boolean; onAccount: () => void };

export function MapScreen({ signedIn, onAccount }: Props) {
  const [availableHeight, setAvailableHeight] = useState(0);
  const map = useRef<MapView>(null);
  const [destination, setDestination] = useState<Destination | null>(null);

  function showDestination(place: Destination | null) {
    setDestination(place);
    if (place?.coordinate) {
      map.current?.animateToRegion({ ...place.coordinate, latitudeDelta: 0.018, longitudeDelta: 0.018 }, 350);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.page} onLayout={event => setAvailableHeight(event.nativeEvent.layout.height)}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>Bogotá</Text>
          <Pressable accessibilityRole="button" onPress={onAccount} style={styles.control}>
            <Text style={styles.link}>{signedIn ? 'Mi cuenta' : 'Iniciar sesión'}</Text>
          </Pressable>
        </View>
        <MapView ref={map} style={styles.map} initialRegion={bogotaRegion}
          showsCompass showsMyLocationButton={false} toolbarEnabled={false}>
          {destination?.coordinate && <Marker coordinate={destination.coordinate} title={destination.name} description="Destino" pinColor={colors.ink} />}
        </MapView>
        <TripPlanner availableHeight={availableHeight} onDestination={showDestination} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.paper },
  header: { paddingHorizontal: 18, paddingVertical: 6, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: colors.ink, fontSize: 28, letterSpacing: -1, fontWeight: '600' },
  map: { flex: 1 },
  control: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 12 },
  link: { color: colors.ink, fontSize: 16, fontWeight: '500' },
});
