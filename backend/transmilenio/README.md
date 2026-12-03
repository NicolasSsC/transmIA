# API TransMilenio

API pública configurada en la app: `https://transmilenio-api-production.up.railway.app`.

El mapa carga estaciones y rutas, permite seleccionar una ruta para ver sus trazados y buses, y consulta vehículos cada 30 segundos mientras la app está activa. El chat consulta el mismo catálogo de estaciones. Las posiciones atrasadas se identifican en pantalla.

El primer despliegue de `transmilenio-api` usa la imagen `node:22-alpine` y lleva `server.mjs` y `service.mjs` codificados dentro del comando de inicio de Railway. Esto permitió desplegar con el acceso de escritura a GitHub bloqueado. Para actualizar ese despliegue hay que regenerar su comando con los archivos nuevos, o conectar el repositorio cuando se habilite el acceso y restablecer `node server.mjs` con raíz `/backend/transmilenio` y su Dockerfile. Los pushes a GitHub todavía no actualizan este servicio.

Ejecuta `pnpm backend` desde la raíz del proyecto con Node 22.13 o superior. Escucha en el puerto 3001. No necesita dependencias adicionales ni claves para consultar los datos públicos.

## Consultas

| Endpoint | Uso |
| --- | --- |
| `/health` | Estado del proceso, independiente de la disponibilidad de las fuentes |
| `/api/transmilenio/routes?q=portal` | Rutas troncales y duales por nombre o código |
| `/api/transmilenio/routes?stationId=3000` | Rutas cuya secuencia representativa contiene la estación |
| `/api/transmilenio/routes?routeId=10073` | Metadatos y secuencia representativa de estaciones de una ruta |
| `/api/transmilenio/stations?q=heroes` | Buscar estaciones, ignorando tildes |
| `/api/transmilenio/stations?lat=4.65&lon=-74.06` | Estaciones ordenadas por distancia en metros en línea recta |
| `/api/transmilenio/shapes?routeId=10073` | Trazados GeoJSON de una ruta |
| `/api/transmilenio/vehicles?routeId=10073` | Posiciones y rumbo de buses de una ruta |

Los filtros son opcionales. Las respuestas incluyen `data`, `count`, `source`, `attribution`, `retrievedAt`, `feedTimestamp` y `stale`. `retrievedAt` es la fecha de consulta de nuestro backend en milisegundos Unix. `feedTimestamp` es la fecha del feed en segundos Unix, cuando está disponible. Los recursos estáticos no proporcionan fecha de publicación en este contrato.

La caché se guarda en memoria durante una hora para datos estáticos y 30 segundos para vehículos. Las solicitudes concurrentes comparten la descarga. Un fallo conserva la última respuesta válida con `stale: true`; sin caché devuelve HTTP 503. Los errores de la fuente tienen 30 segundos de espera antes de reintentar. Las posiciones con más de dos minutos también se marcan atrasadas.

## Fuentes y alcance

Integra los servicios públicos de [Bus Tracking de dieramirezma](https://github.com/dieramirezma/bus-tracking), que procesa datos de TRANSMILENIO S.A. Se consultan `/vehicles` de su API y los archivos `trunk-routes.json`, `stations.geojson` y `trunk-shapes.geojson` de su web. La implementación del adaptador es propia.

La disponibilidad depende de esos servicios y del [GTFS oficial](https://gtfs.transmilenio.gov.co/). Las estaciones y secuencias corresponden al procesamiento troncal/dual del proveedor. La secuencia por ruta representa un viaje seleccionado por el proveedor. Los horarios, llegadas estimadas, transbordos y planificación de viajes requieren integrar información adicional de GTFS.

## Configuración y Railway

| Variable | Predeterminado |
| --- | --- |
| `PORT` | `3001` |
| `BUS_TRACKING_API_URL` | `https://bus-tracking-api-o6pd.onrender.com` |
| `BUS_TRACKING_DATA_URL` | `https://bus-tracking.dieramirezma.dev/data` |

En Railway se puede ejecutar como un servicio Node con comando de inicio `node backend/transmilenio/server.mjs` y comprobación de salud `/health`. Configura las variables en el servicio. Para pruebas locales puedes definirlas en PowerShell antes de ejecutar `pnpm backend`.

Ejecuta `pnpm backend:test` para verificar la caché, fallos del proveedor, antigüedad de posiciones, búsquedas, coordenadas y respuestas HTTP con datos de prueba.
