const SOURCE = 'https://github.com/dieramirezma/bus-tracking';
const normalize = (value) => String(value).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function distanceMeters(lat, lon, otherLat, otherLon) {
  const radians = (degrees) => degrees * Math.PI / 180;
  const a = Math.sin(radians(otherLat - lat) / 2) ** 2
    + Math.cos(radians(lat)) * Math.cos(radians(otherLat)) * Math.sin(radians(otherLon - lon) / 2) ** 2;
  return Math.round(6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, a))));
}

export function createTransitService({
  fetcher = fetch,
  now = Date.now,
  apiUrl = process.env.BUS_TRACKING_API_URL || 'https://bus-tracking-api-o6pd.onrender.com',
  dataUrl = process.env.BUS_TRACKING_DATA_URL || 'https://bus-tracking.dieramirezma.dev/data',
} = {}) {
  const cache = new Map();
  const pending = new Map();
  const retryAfter = new Map();
  const resources = {
    routes: { url: `${dataUrl}/trunk-routes.json`, ttl: 3600000 },
    stations: { url: `${dataUrl}/stations.geojson`, ttl: 3600000 },
    shapes: { url: `${dataUrl}/trunk-shapes.geojson`, ttl: 3600000 },
    vehicles: { url: `${apiUrl}/vehicles`, ttl: 30000 },
  };

  function validate(name, data) {
    if (name === 'routes') {
      return data && typeof data === 'object' && !Array.isArray(data)
        && Object.values(data).every(r => typeof r.id === 'string' && typeof r.shortName === 'string'
          && typeof r.longName === 'string' && Array.isArray(r.stations));
    }
    if (name === 'vehicles') {
      return Array.isArray(data?.vehicles) && Number.isFinite(data.fetchedAt)
        && (data.feedTimestamp === null || Number.isFinite(data.feedTimestamp))
        && typeof data.stale === 'boolean'
        && data.vehicles.every(v => typeof v.id === 'string' && typeof v.routeId === 'string'
          && Number.isFinite(v.lat) && Number.isFinite(v.lon) && Number.isFinite(v.timestamp));
    }
    return data?.type === 'FeatureCollection' && Array.isArray(data.features)
      && data.features.every(f => f.properties && Array.isArray(f.geometry?.coordinates)
        && (name === 'stations'
          ? f.geometry.type === 'Point' && typeof f.properties.id === 'string'
            && typeof f.properties.name === 'string' && f.geometry.coordinates.length >= 2
            && f.geometry.coordinates.every(Number.isFinite)
          : f.geometry.type === 'LineString' && typeof f.properties.routes === 'string'));
  }

  async function read(name) {
    const resource = resources[name];
    const saved = cache.get(name);
    if (saved && now() - saved.retrievedAt < resource.ttl) return { ...saved, stale: false };
    if (pending.has(name)) return pending.get(name);
    if (now() < (retryAfter.get(name) || 0)) {
      if (saved) return { ...saved, stale: true };
      throw new Error('SOURCE_UNAVAILABLE');
    }
    const request = (async () => {
      try {
        const response = await fetcher(resource.url, { signal: AbortSignal.timeout(15000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (!validate(name, data)) throw new Error('INVALID_SOURCE_DATA');
        const entry = { data, retrievedAt: now() };
        cache.set(name, entry);
        return { ...entry, stale: false };
      } catch {
        retryAfter.set(name, now() + 30000);
        if (saved) return { ...saved, stale: true };
        throw new Error('SOURCE_UNAVAILABLE');
      }
    })();
    pending.set(name, request);
    try { return await request; } finally { pending.delete(name); }
  }

  async function query(name, params) {
    const result = await read(name);
    const routeId = params.get('routeId');
    const search = normalize(params.get('q') || '').trim();
    let data = result.data;
    let stale = result.stale;
    let feedTimestamp = null;
    if (name === 'routes') {
      data = Object.values(data).filter(r => (!routeId || r.id === routeId)
        && normalize(`${r.shortName} ${r.longName}`).includes(search)
        && (!params.get('stationId') || r.stations.includes(params.get('stationId'))));
    }
    if (name === 'stations') {
      data = data.features.filter(f => normalize(f.properties.name).includes(search))
        .map(f => ({ id: f.properties.id, name: f.properties.name,
          latitude: f.geometry.coordinates[1], longitude: f.geometry.coordinates[0] }));
      if (params.has('lat') || params.has('lon')) {
        const lat = Number(params.get('lat'));
        const lon = Number(params.get('lon'));
        if (!params.get('lat') || !params.get('lon') || !Number.isFinite(lat) || !Number.isFinite(lon)
          || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
          throw new Error('INVALID_COORDINATES');
        }
        data = data.map(s => ({ ...s, distanceMeters: distanceMeters(lat, lon, s.latitude, s.longitude) }))
          .sort((a, b) => a.distanceMeters - b.distanceMeters);
      }
    }
    if (name === 'shapes') {
      data = { ...data, features: data.features.filter(f => !routeId || f.properties.routes.includes(`,${routeId},`)) };
    }
    if (name === 'vehicles') {
      feedTimestamp = data.feedTimestamp;
      stale ||= data.stale || !feedTimestamp || now() - feedTimestamp * 1000 > 120000
        || now() - data.fetchedAt > 120000;
      data = data.vehicles.filter(v => !routeId || v.routeId === routeId)
        .map(v => ({ ...v, stale: stale || now() - v.timestamp * 1000 > 120000 }));
    }
    return { source: SOURCE, attribution: 'Datos de TRANSMILENIO S.A., procesados por Bus Tracking',
      retrievedAt: result.retrievedAt, feedTimestamp, stale, count: data.features?.length ?? data.length, data };
  }

  return { query };
}
