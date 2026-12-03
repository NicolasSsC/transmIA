import test from 'node:test';
import assert from 'node:assert/strict';
import { createTransitService, distanceMeters } from './service.mjs';
import { createApi } from './server.mjs';

const routes = { '1': { id: '1', shortName: 'B10', longName: 'Portal del Norte', stations: ['a'] } };

test('comparte solicitudes concurrentes y conserva caché marcada al fallar la fuente', async () => {
  let time = 100000;
  let requests = 0;
  const service = createTransitService({ now: () => time, fetcher: async () => {
    requests++;
    if (requests > 1) throw new Error('offline');
    return Response.json(routes);
  } });
  const params = new URLSearchParams('q=norte&stationId=a');
  const results = await Promise.all([service.query('routes', params), service.query('routes', params)]);
  assert.equal(requests, 1);
  assert.equal(results[0].count, 1);
  assert.equal(results[0].stale, false);
  time += 3600001;
  assert.equal((await service.query('routes', params)).stale, true);
  await service.query('routes', params);
  assert.equal(requests, 2);
});

test('un feed antiguo y reportes antiguos se marcan como atrasados', async () => {
  const service = createTransitService({ now: () => 500000, fetcher: async () => Response.json({
    fetchedAt: 500000, feedTimestamp: 100, stale: false,
    vehicles: [{ id: 'v', routeId: '1', lat: 4.6, lon: -74, timestamp: 100 }],
  }) });
  const result = await service.query('vehicles', new URLSearchParams('routeId=1'));
  assert.equal(result.stale, true);
  assert.equal(result.data[0].stale, true);
});

test('busca sin tildes, calcula cercanía y rechaza coordenadas incompletas', async () => {
  const service = createTransitService({ fetcher: async () => Response.json({ type: 'FeatureCollection',
    features: [{ properties: { id: 'a', name: 'Héroes' }, geometry: { type: 'Point', coordinates: [-74, 4.6] } }],
  }) });
  const result = await service.query('stations', new URLSearchParams('q=heroes&lat=4.6&lon=-74'));
  assert.equal(result.data[0].distanceMeters, 0);
  assert.ok(distanceMeters(4.6, -74, 4.61, -74) > 1000);
  await assert.rejects(service.query('stations', new URLSearchParams('lat=4.6')), /INVALID_COORDINATES/);
});

test('HTTP entrega 503 ante datos inválidos y mantiene health independiente', async (t) => {
  const api = createApi(createTransitService({ fetcher: async () => Response.json({ broken: true }) }));
  await new Promise(resolve => api.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => api.close(resolve)));
  const base = `http://127.0.0.1:${api.address().port}`;
  assert.equal((await fetch(`${base}/health`)).status, 200);
  assert.equal((await fetch(`${base}/api/transmilenio/vehicles`)).status, 503);
  assert.equal((await fetch(`${base}/missing`)).status, 404);
  assert.equal((await fetch(`${base}/health`, { method: 'POST' })).status, 405);
});
