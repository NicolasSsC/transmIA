import { getTransit, type Station } from '../../services/transit';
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

export async function loadStations(): Promise<Destination[]> {
  const result = await getTransit<Station[]>('stations');
  return result.data.map(station => ({
    name: station.name,
    coordinate: { latitude: station.latitude, longitude: station.longitude },
  })).sort((a, b) => a.name.localeCompare(b.name, 'es'));
}
