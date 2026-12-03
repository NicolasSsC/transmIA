import { useEffect, useMemo, useState, type RefObject } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { getTransit, type Route, type Station, type Shapes, type Vehicle } from '../../services/transit';
import { colors } from '../../theme';
import { bogotaRegion } from './bogota';
import type { Destination } from '../trip/destinations';

type Props = { mapRef: RefObject<MapView | null>; destination: Destination | null };
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function TransitMap({ mapRef, destination }: Props) {
  const [stations, setStations] = useState<Station[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Route | null>(null);
  const [stationId, setStationId] = useState<string | null>(null);
  const [shapes, setShapes] = useState<Shapes>({ features: [] });
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [catalogStatus, setCatalogStatus] = useState('Cargando estaciones y rutas…');
  const [liveStatus, setLiveStatus] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [active, setActive] = useState(AppState.currentState === 'active');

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
    setShapes({ features: [] });
    if (!selected) return;
    const controller = new AbortController();
    getTransit<Shapes>('shapes', { routeId: selected.id }, controller.signal).then(result => {
      if (!controller.signal.aborted) setShapes(result.data);
    }).catch(() => {
      if (!controller.signal.aborted) setCatalogStatus('No se pudo cargar el trazado. Selecciona la ruta para reintentar.');
    });
    return () => controller.abort();
  }, [selected]);

  useEffect(() => {
    setVehicles([]);
    setLiveStatus('');
    if (!selected || !active) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const result = await getTransit<Vehicle[]>('vehicles', { routeId: selected!.id }, controller.signal);
        if (controller.signal.aborted) return;
        setVehicles(result.data);
        const old = result.stale || result.data.some(vehicle => vehicle.stale);
        setLiveStatus(old ? 'Posiciones atrasadas' : `${result.data.length} buses reportados`);
      } catch {
        if (controller.signal.aborted) return;
        setVehicles([]);
        setLiveStatus('Posiciones no disponibles');
      }
      timer = setTimeout(refresh, 30000);
    }
    setLiveStatus('Consultando buses…');
    void refresh();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [selected, active]);

  const visibleRoutes = useMemo(() => routes.filter(route => (!stationId || route.stations.includes(stationId))
    && normalize(`${route.shortName} ${route.longName}`).includes(normalize(query))), [routes, stationId, query]);
  const visibleStations = selected ? stations.filter(station => selected.stations.includes(station.id)) : stations;

  return <View style={styles.container}>
    <View style={styles.controls}>
      <TextInput value={query} onChangeText={setQuery} placeholder="Buscar ruta de TransMilenio" accessibilityLabel="Buscar ruta de TransMilenio" style={styles.input} />
      {(selected || stationId) && <Pressable onPress={() => { setSelected(null); setStationId(null); }} accessibilityRole="button">
        <Text style={styles.text}>Ver toda la red</Text>
      </Pressable>}
      <ScrollView horizontal keyboardShouldPersistTaps="handled" style={styles.routeList}>
        {visibleRoutes.map(route => <Pressable key={route.id} accessibilityRole="button" accessibilityState={{ selected: selected?.id === route.id }}
          onPress={() => { setSelected({ ...route }); setCatalogStatus(''); }}
          style={[styles.route, selected?.id === route.id && styles.selected]}>
          <Text style={[styles.text, selected?.id === route.id && styles.selectedText]}>{route.shortName} · {route.longName}</Text>
        </Pressable>)}
      </ScrollView>
      {routes.length > 0 && visibleRoutes.length === 0 && <Text style={styles.text}>Sin rutas para esta búsqueda.</Text>}
      {!!catalogStatus && <Pressable onPress={() => setAttempt(value => value + 1)}><Text style={styles.text}>{catalogStatus}</Text></Pressable>}
      {!!liveStatus && <Text style={styles.text}>{liveStatus}</Text>}
    </View>
    <MapView ref={mapRef} style={styles.container} initialRegion={bogotaRegion} showsCompass showsMyLocationButton={false} toolbarEnabled={false}>
      {shapes.features.map(feature => <Polyline key={feature.properties.shapeId}
        coordinates={feature.geometry.coordinates.map(([longitude, latitude]) => ({ latitude, longitude }))}
        strokeColor={colors.accent} strokeWidth={4} />)}
      {visibleStations.map(station => <Marker key={`station-${station.id}`} coordinate={station} title={station.name}
        description="Toca para consultar rutas" pinColor={colors.muted}
        onPress={() => { setStationId(station.id); setQuery(''); }} />)}
      {vehicles.map(vehicle => <Marker key={`bus-${vehicle.id}`} coordinate={{ latitude: vehicle.lat, longitude: vehicle.lon }}
        title={`${selected?.shortName || ''} · ${vehicle.label || vehicle.id}`}
        description={`${vehicle.stale ? 'Reporte atrasado' : 'Último reporte'} · ${new Date(vehicle.timestamp * 1000).toLocaleTimeString()}`}
        pinColor={vehicle.stale ? colors.muted : colors.accent} />)}
      {destination?.coordinate && <Marker coordinate={destination.coordinate} title={destination.name} description="Destino" pinColor={colors.ink} />}
    </MapView>
    <Text style={styles.attribution}>Datos de TransMilenio S.A. · Bus Tracking</Text>
  </View>;
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  controls: { paddingHorizontal: 16, paddingBottom: 8, backgroundColor: colors.paper },
  input: { minHeight: 42, color: colors.ink, fontSize: 15 },
  routeList: { maxHeight: 44, marginVertical: 4 },
  route: { borderWidth: 1, borderColor: colors.line, borderRadius: 8, padding: 10, marginRight: 8 },
  selected: { backgroundColor: colors.ink },
  selectedText: { color: colors.paper },
  text: { color: colors.muted, fontSize: 13 },
  attribution: { color: colors.muted, backgroundColor: colors.paper, fontSize: 10, paddingHorizontal: 16, paddingVertical: 3 },
});
