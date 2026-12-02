import type { LatLng } from 'react-native-maps';

export type Destination = { name: string; coordinate?: LatLng; corridor?: string };

function words(text: string) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

export function destinationText(message: string) {
  return message.trim().replace(/^[¿¡\s]+|[?!.\s]+$/g, '')
    .replace(/^(?:hola[, ]+)?(?:(?:cómo|como)\s+(?:puedo\s+)?(?:llego|llegar|ir)|(?:me gustaría|quisiera|quiero|necesito|debo|puedo)\s+(?:llegar|ir|viajar|llegarme)|(?:me llevas|llévame|llevame|voy|ir|llegar))\s+(?:hasta\s+)?(?:al?\s+|hacia\s+)?/i, '')
    .replace(/^(?:(?:la|el)\s+)?estaci[oó]n(?:\s+de)?\s+/i, '')
    .replace(/,?\s+por favor$/i, '').trim();
}

export function needsDestination(text: string) {
  return /^(?:|hola|buenas|buenos dias|ayuda|quiero ir|como llego|como llego a|una estacion|estacion|a donde voy)$/.test(words(text));
}

export function isStreetAddress(text: string) {
  return /#|\b(?:con|nro|numero|número)\b|\d\s*[-–]\s*\d/.test(text.toLowerCase());
}

function stationKey(value: string) {
  return words(value).split(' ').filter(word => !['el', 'la', 'los', 'las', 'de', 'del', 'estacion'].includes(word)).join(' ');
}

export function stationMatches(text: string, stations: Destination[]) {
  const key = stationKey(text);
  if (!key) return [];
  const terms = key.split(' ');
  const exact = stations.filter(s => stationKey(s.name) === key);
  if (exact.length) return exact;
  return stations.filter(s => {
    const tokens = stationKey(s.name).split(' ');
    return terms.every(term => tokens.some(token => token === term || (term.length >= 3 && token.startsWith(term))));
  });
}

export function followUpChoice(text: string, options: Destination[]) {
  const reply = words(text).replace(/^(?:la |el |opcion )+/, '');
  const ordinals = ['primera', 'segunda', 'tercera', 'cuarta'];
  const index = /^[1-4]$/.test(reply) ? Number(reply) - 1 : ordinals.indexOf(reply);
  if (index >= 0) return options[index];
  const matches = stationMatches(text, options);
  return matches.length === 1 ? matches[0] : undefined;
}

export function transitUrl(place: Destination) {
  const value = place.coordinate
    ? `${place.coordinate.latitude},${place.coordinate.longitude}`
    : `${place.name}, Bogotá, Colombia`;
  return 'https://www.google.com/maps/dir/?api=1&travelmode=transit&destination=' + encodeURIComponent(value);
}

type StationRecord = {
  attributes?: { NOMBRE_EST?: string; TRONCAL?: string };
  geometry?: { x?: number; y?: number };
};

let catalog: Destination[] | undefined;

export async function loadStations(): Promise<Destination[]> {
  if (catalog) return catalog;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const layer = 'https://serviciosgis.catastrobogota.gov.co/arcgis/rest/services/Mapa_Referencia/Mapa_Referencia/MapServer/9/query';
    const response = await fetch(layer + '?where=1%3D1&outFields=NOMBRE_EST%2CTRONCAL&returnGeometry=true&outSR=4326&f=json', { signal: controller.signal });
    if (!response.ok) throw new Error('station catalog unavailable');
    const data: { features?: StationRecord[] } = await response.json();
    const stations: Destination[] = [];
    for (const record of data.features ?? []) {
      const name = record.attributes?.NOMBRE_EST?.trim();
      const x = record.geometry?.x;
      const y = record.geometry?.y;
      if (name && typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y)) {
        stations.push({ name, corridor: record.attributes?.TRONCAL, coordinate: { latitude: y, longitude: x } });
      }
    }
    if (!stations.length) throw new Error('empty station catalog');
    catalog = stations.sort((a, b) => a.name.localeCompare(b.name, 'es'));
    return catalog;
  } finally {
    clearTimeout(timer);
  }
}
