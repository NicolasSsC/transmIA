import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { AppState, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Location from 'expo-location';
import MapView, { Marker, Polyline, type LatLng } from 'react-native-maps';
import { getTransit, type Route, type Station, type Shapes, type TripLeg, type Vehicle } from '../../services/transit';
import { colors } from '../../theme';
import { bogotaRegion } from './bogota';
import type { Destination } from '../trip/destinations';

type RouteGroup = { key: string; shortName: string; longName: string; variants: Route[] };

type Props = { mapRef: RefObject<MapView | null>; destination: Destination | null; trip: TripLeg[] | null; onEndTrip: () => void };
const markerImages = {
  person: require('./markers/person.png'),
  bus: require('./markers/bus.png'),
  staleBus: require('./markers/bus-stale.png'),
  station: require('./markers/station.png'),
};
const markerCenter = { x: 0.5, y: 0.5 };

const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function tripSegment(points: LatLng[], stops: Station[]) {
  function nearest(stop: Station) {
    let index = 0;
    let distance = Infinity;
    points.forEach((point, candidate) => {
      const squared = (point.latitude - stop.latitude) ** 2 + (point.longitude - stop.longitude) ** 2;
      if (squared < distance) { index = candidate; distance = squared; }
    });
    return { index, distance };
  }
  const first = nearest(stops[0]);
  const last = nearest(stops[stops.length - 1]);
  if (first.distance > 0.000009 || last.distance > 0.000009 || first.index === last.index) return [];
  return points.slice(Math.min(first.index, last.index), Math.max(first.index, last.index) + 1);
}

export function TransitMap({ mapRef, destination, trip, onEndTrip }: Props) {
  const tripActive = useRef(false);
  const [panel, setPanel] = useState(false);
  const [tracking, setTracking] = useState(false);
  const [following, setFollowing] = useState(false);
  const [position, setPosition] = useState<LatLng | null>(null);
  const [locationError, setLocationError] = useState('');
  const [stations, setStations] = useState<Station[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<RouteGroup | null>(null);
  const [pressedStation, setPressedStation] = useState<Station | null>(null);
  const [stationId, setStationId] = useState<string | null>(null);
  const [shapes, setShapes] = useState<{ id: string; points: LatLng[] }[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [catalogStatus, setCatalogStatus] = useState('Cargando estaciones y rutas…');
  const [liveStatus, setLiveStatus] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [active, setActive] = useState(AppState.currentState !== 'background');

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setActive(state === 'active'));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setCatalogStatus('Cargando estaciones y rutas…');
    Promise.all([
      getTransit<Station[]>('stations', {}, controller.signal),
      getTransit<Route[]>('routes', {}, controller.signal),
    ]).then(([stationResult, routeResult]) => {
      if (controller.signal.aborted) return;
      setStations(stationResult.data);
      setRoutes(routeResult.data);
      setCatalogStatus(stationResult.stale || routeResult.stale ? 'Catálogo guardado · actualización pendiente' : '');
    }).catch(() => {
      if (!controller.signal.aborted) setCatalogStatus('No se pudo actualizar el transporte. Toca para reintentar.');
    });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    if (!trip) {
      if (tripActive.current) {
        setTracking(false);
        setFollowing(false);
        setPosition(null);
        setLocationError('');
      }
      tripActive.current = false;
      return;
    }
    tripActive.current = true;
    setPanel(false);
    setPressedStation(null);
    setSelected(null);
    setTracking(true);
    setFollowing(true);
    mapRef.current?.fitToCoordinates(trip.flatMap(leg => leg.stops), {
      edgePadding: { top: 145, bottom: 90, left: 35, right: 35 }, animated: true,
    });
  }, [trip, mapRef]);

  useEffect(() => {
    if (!tracking || !active) return;
    let cancelled = false;
    let watcher: Location.LocationSubscription | undefined;
    async function watch() {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (cancelled) return;
        if (!permission.granted) {
          setLocationError('Permite la ubicación para seguir tu posición.');
          setTracking(false);
          return;
        }
        const subscription = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, distanceInterval: 5, timeInterval: 3000 },
          ({ coords }) => {
            if (cancelled) return;
            setPosition({ latitude: coords.latitude, longitude: coords.longitude });
            setLocationError('');
          },
          () => { if (!cancelled) setLocationError('No se pudo actualizar tu ubicación.'); },
        );
        if (cancelled) subscription.remove();
        else watcher = subscription;
      } catch {
        if (!cancelled) {
          setLocationError('No se pudo obtener tu ubicación.');
          setTracking(false);
        }
      }
    }
    void watch();
    return () => { cancelled = true; watcher?.remove(); };
  }, [tracking, active]);

  useEffect(() => {
    if (tracking && following && position) mapRef.current?.animateCamera({ center: position }, { duration: 450 });
  }, [position, tracking, following, mapRef]);

  useEffect(() => {
    setShapes([]);
    setVehicles([]);
    setLiveStatus('');
    const legs = trip ?? (selected?.variants.map(route => ({ routeId: route.id, stops: undefined })) ?? []);
    if (!legs.length || !active) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    Promise.allSettled(legs.map(async leg => {
      const { data } = await getTransit<Shapes>('shapes', { routeId: leg.routeId }, controller.signal);
      return data.features.flatMap((shape, index) => {
        let points = shape.geometry.coordinates.map(([longitude, latitude]) => ({ latitude, longitude }));
        if (leg.stops) points = tripSegment(points, leg.stops);
        return points.length > 1 ? [{ id: leg.routeId + ':' + index, points }] : [];
      });
    })).then(results => {
      if (!controller.signal.aborted) {
        setShapes(results.flatMap(result => result.status === 'fulfilled' ? result.value : []));
      }
    });
    async function refresh() {
      const ids = [...new Set(legs.map(leg => leg.routeId))];
      const results = await Promise.allSettled(ids.map(routeId =>
        getTransit<Vehicle[]>('vehicles', { routeId }, controller.signal)));
      if (controller.signal.aborted) return;
      const available = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
      const buses = [...new Map(available.flatMap(result => result.data).map(bus => [bus.id, bus])).values()];
      setVehicles(buses);
      setLiveStatus(!available.length ? 'Posiciones no disponibles'
        : available.some(result => result.stale) || buses.some(bus => bus.stale) ? 'Hay posiciones atrasadas'
        : buses.length + ' buses reportados');
      timer = setTimeout(refresh, 30000);
    }
    setLiveStatus('Consultando buses.');
    void refresh();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [selected, trip, active]);

  const visibleRoutes = useMemo(() => {
    const groups = new Map<string, RouteGroup>();
    const search = normalize(query.trim());
    for (const route of routes) {
      if (stationId && !route.stations.includes(stationId)) continue;
      if (!normalize(route.shortName + ' ' + route.longName).includes(search)) continue;
      const key = JSON.stringify([normalize(route.shortName.trim()), normalize(route.longName.trim())]);
      const group = groups.get(key);
      if (group) group.variants.push(route);
      else groups.set(key, { key, shortName: route.shortName, longName: route.longName, variants: [route] });
    }
    return [...groups.values()];
  }, [routes, stationId, query]);
  const tripStops = trip ? [...new Map(trip.flatMap(leg => leg.stops).map(stop => [stop.id, stop])).values()] : [];
  const visibleStations = trip ? tripStops : selected ? stations.filter(station => selected.variants.some(route => route.stations.includes(station.id))) : stations;

  function pressStation(station: Station) {
    if (trip) return;
    if (pressedStation?.id !== station.id) {
      setPressedStation(station);
      return;
    }
    setPressedStation(null);
    setStationId(station.id);
    setQuery('');
    setPanel(true);
  }

  return <View style={styles.container}>
    <MapView ref={mapRef} style={styles.container} initialRegion={bogotaRegion} showsCompass showsMyLocationButton={false} toolbarEnabled={false}
      onPanDrag={() => setFollowing(false)}>
      {shapes.map(line => <Polyline key={line.id} coordinates={line.points} strokeColor={colors.accent} strokeWidth={4} />)}
      {visibleStations.map(station => <Marker key={`station-${station.id}`} coordinate={station}
        title={trip ? station.name : undefined} accessibilityLabel={station.name}
        image={markerImages.station} anchor={markerCenter}
        onPress={() => pressStation(station)} />)}
      {vehicles.map(vehicle => <Marker key={`bus-${vehicle.id}`} coordinate={{ latitude: vehicle.lat, longitude: vehicle.lon }}
        title={`${selected?.shortName || ''} · ${vehicle.label || vehicle.id}`}
        description={`${vehicle.stale ? 'Reporte atrasado' : 'Último reporte'} · ${new Date(vehicle.timestamp * 1000).toLocaleTimeString()}`}
        image={vehicle.stale ? markerImages.staleBus : markerImages.bus} anchor={markerCenter} zIndex={2} />)}
      {!trip && destination?.coordinate && <Marker coordinate={destination.coordinate} title={destination.name} description="Destino" pinColor={colors.ink} />}
      {tracking && position && <Marker coordinate={position} title="Tu ubicación" image={markerImages.person} anchor={markerCenter} zIndex={10} />}
    </MapView>
    {!trip && <Pressable accessibilityRole="button" style={[styles.overlay, styles.panelButton]} onPress={() => { setPressedStation(null); setPanel(true); }}>
      <Text style={styles.text}>Rutas y buses</Text>
    </Pressable>}
    {!trip && pressedStation && (
      <Pressable accessibilityRole="button" accessibilityLabel={`Ver rutas de ${pressedStation.name}`}
        style={[styles.overlay, styles.stationSelection]} onPress={() => pressStation(pressedStation)}>
        <Text style={styles.action}>{pressedStation.name}</Text>
        <Text style={styles.text}>Ver rutas</Text>
      </Pressable>
    )}
    {trip && <View style={[styles.overlay, styles.tripCard]}>
      {trip.map((leg, index) => <Text key={leg.routeId + ':' + index} style={styles.text}>
        {leg.service} · {leg.stops[0].name} → {leg.stops[leg.stops.length - 1].name}
      </Text>)}
      {!!liveStatus && <Text style={styles.text}>{liveStatus}</Text>}
      <Pressable accessibilityRole="button" style={styles.control} onPress={onEndTrip}><Text style={styles.action}>Finalizar viaje</Text></Pressable>
    </View>}
    <View style={[styles.overlay, styles.location]}>
      {!!locationError && <Text style={styles.text}>{locationError}</Text>}
      <Pressable accessibilityRole="button" style={styles.control} onPress={() => {
        if (tracking && following) setFollowing(false);
        else { setLocationError(''); setTracking(true); setFollowing(true); }
      }}><Text style={styles.action}>{tracking && following ? 'Pausar seguimiento' : 'Mi ubicación'}</Text></Pressable>
    </View>
    <Modal visible={panel && !trip} transparent animationType="fade" onRequestClose={() => setPanel(false)}>
      <View style={styles.modal}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Cerrar" onPress={() => setPanel(false)} />
    <View style={styles.drawer}>
      <Pressable accessibilityRole="button" onPress={() => setPanel(false)} style={styles.control}>
        <Text style={styles.text}>Cerrar rutas y buses</Text>
      </Pressable>
      <TextInput value={query} onChangeText={setQuery} placeholder="Buscar ruta de TransMilenio" accessibilityLabel="Buscar ruta de TransMilenio" style={styles.input} />
      {(selected || stationId) && <Pressable onPress={() => { setSelected(null); setStationId(null); }} accessibilityRole="button">
        <Text style={styles.text}>Ver toda la red</Text>
      </Pressable>}
      <ScrollView keyboardShouldPersistTaps="handled">
        {visibleRoutes.map(route => <Pressable key={route.key} accessibilityRole="button" accessibilityState={{ selected: selected?.key === route.key }}
          onPress={() => { setSelected(route); setPanel(false); }}
          style={[styles.route, selected?.key === route.key && styles.selected]}>
          <Text style={[styles.text, selected?.key === route.key && styles.selectedText]}>{route.shortName} · {route.longName}</Text>
        </Pressable>)}
      </ScrollView>
      {routes.length > 0 && visibleRoutes.length === 0 && <Text style={styles.text}>Sin rutas para esta búsqueda.</Text>}
      {!!catalogStatus && <Pressable onPress={() => setAttempt(value => value + 1)}><Text style={styles.text}>{catalogStatus}</Text></Pressable>}
      {!!liveStatus && <Text style={styles.text}>{liveStatus}</Text>}
    </View>
      </View>
    </Modal>
    <Text style={styles.attribution}>Datos de TransMilenio S.A. · Bus Tracking</Text>
  </View>;
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  modal: { flex: 1, alignItems: 'flex-end', backgroundColor: 'rgba(0,0,0,0.25)' },
  drawer: { flex: 1, width: '85%', maxWidth: 380, backgroundColor: colors.paper, padding: 14, gap: 6 },
  overlay: { position: 'absolute', backgroundColor: colors.paper, borderColor: colors.line, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10 },
  control: { minHeight: 44, justifyContent: 'center' },
  action: { color: colors.ink, fontWeight: '600' },
  panelButton: { top: 12, right: 12, paddingVertical: 12 },
  stationSelection: { top: 62, left: 12, maxWidth: '80%', paddingVertical: 8, gap: 3 },
  tripCard: { top: 12, left: 12, right: 12, paddingTop: 10, gap: 4 },
  location: { right: 12, bottom: 32, maxWidth: '80%' },
  input: { minHeight: 42, color: colors.ink, fontSize: 15 },
  route: { borderWidth: 1, borderColor: colors.line, borderRadius: 8, padding: 10, marginRight: 8 },
  selected: { backgroundColor: colors.ink },
  selectedText: { color: colors.paper },
  text: { color: colors.muted, fontSize: 13 },
  attribution: { color: colors.muted, backgroundColor: colors.paper, fontSize: 10, paddingHorizontal: 16, paddingVertical: 3 },
});
