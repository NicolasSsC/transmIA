export const transitApiUrl = (process.env.EXPO_PUBLIC_TRANSIT_API_URL
  || 'https://transmilenio-api-production.up.railway.app').replace(/\/$/, '');

export type TransitResponse<T> = { data: T; stale: boolean; retrievedAt: number; feedTimestamp: number | null };
export type Station = { id: string; name: string; latitude: number; longitude: number; distanceMeters?: number };
export type Route = { id: string; shortName: string; longName: string; stations: string[] };
export type TripLeg = { routeId: string; service: string; stops: Station[] };
export type Vehicle = { id: string; label: string; lat: number; lon: number; timestamp: number; stale: boolean };
export type Shapes = { features: { properties: { shapeId: string }; geometry: { coordinates: number[][] } }[] };

export async function getTransit<T>(resource: string, params: Record<string, string> = {}, signal?: AbortSignal): Promise<TransitResponse<T>> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort);
  if (signal?.aborted) controller.abort();
  const timer = setTimeout(abort, 20000);
  try {
    const query = Object.entries(params).map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join('&');
    const response = await fetch(`${transitApiUrl}/api/transmilenio/${resource}?${query}`, { signal: controller.signal });
    if (!response.ok) throw new Error(`Transit HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
