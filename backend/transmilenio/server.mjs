import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { createTransitService } from './service.mjs';

export function createApi(service = createTransitService()) {
  return createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    const send = (status, body) => { res.writeHead(status); res.end(JSON.stringify(body)); };
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return send(405, { error: 'METHOD_NOT_ALLOWED' });
    }
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/health') return send(200, { status: 'ok', service: 'transmia-transit' });
    const resource = url.pathname.match(/^\/api\/transmilenio\/(routes|stations|shapes|vehicles)$/)?.[1];
    if (!resource) return send(404, { error: 'NOT_FOUND' });
    try {
      send(200, await service.query(resource, url.searchParams));
    } catch (error) {
      if (error.message === 'INVALID_COORDINATES') {
        return send(400, { error: error.message, message: 'Envía lat y lon válidas.' });
      }
      send(503, { error: 'SOURCE_UNAVAILABLE', message: 'La fuente de transporte no está disponible. Intenta de nuevo más tarde.' });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createApi();
  server.listen(Number(process.env.PORT || 3001), '0.0.0.0', () => {
    console.log(`API TransMilenio en puerto ${server.address().port}`);
  });
  const shutdown = () => server.close(() => process.exit(0));
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
