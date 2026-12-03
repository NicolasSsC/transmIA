# transmIA

## API de TransMilenio

Ejecuta `pnpm backend` para iniciar la API en `http://localhost:3001`. Incluye búsqueda de rutas y estaciones, estaciones cercanas, trazados GeoJSON y posiciones de buses mediante los servicios públicos de Bus Tracking. Consulta [endpoints, fuentes y configuración](backend/transmilenio/README.md). Ejecuta `pnpm backend:test` para verificar el adaptador.

App de Android e iOS con Expo SDK 58, React Native y TypeScript. Abre directamente en el mapa de Bogotá. Puedes desplazarte, hacer zoom y escribir el destino en «Planea tu viaje».

## Ejecutar en desarrollo

Desde una laptop con Git y Node.js 22.13 o superior (incluye npm):

```sh
git clone https://github.com/NicolasSsC/transmIA.git
cd transmIA
npm start
```

El primer arranque instala las dependencias con la versión de pnpm del proyecto. Para probar el mapa y el chat, basta con conexión a internet. Deja la terminal abierta y escanea el QR desde el teléfono en la misma red.

Abre el proyecto con Expo Go compatible con SDK 58 o una compilación de desarrollo. El mapa necesita conexión a internet para cargar la cartografía. En un teléfono Android con una compilación propia, habilita Maps SDK for Android en Google Cloud, restringe la clave al paquete Android y al certificado de firma y define `GOOGLE_MAPS_ANDROID_API_KEY` antes de compilar. En iOS se usa Apple Maps. La clave de Android se aplica desde `app.config.js`.

## APK de prueba para Android

El perfil `preview` de EAS Build genera un APK firmado para instalar directamente en Android. Desde el proyecto:

```powershell
pnpm dlx eas-cli@latest login
pnpm dlx eas-cli@latest build --platform android --profile preview
```

En el primer uso vincula el proyecto a tu cuenta de Expo y crea o selecciona la credencial de firma de Android. El identificador de la aplicación es `com.transmia.app`. Para el mapa, habilita Maps SDK for Android y configura `GOOGLE_MAPS_ANDROID_API_KEY` en el entorno `preview` de EAS. Restringe la clave a Maps SDK for Android y al paquete y la huella SHA-1 de la credencial que firma ese APK. Cuando termines de configurar la clave, vuelve a compilar para incluirla en el APK.

EAS proporciona un enlace para descargar el APK. La app instalada funciona sin Expo abierto en el PC. Sigue usando internet para el mapa, el inicio de sesión y las consultas.

## Cuenta y backend

El botón «Iniciar sesión» abre el formulario. El acceso requiere un usuario confirmado en el servicio de autenticación. Al entrar o salir, el formulario se cierra y se conserva la vista del mapa. La sesión se conserva en el almacenamiento protegido del teléfono hasta cerrar sesión o hasta que el servidor la invalide. La pantalla de acceso recuerda el último correo utilizado.

El proyecto [taller-movil en Railway](https://railway.com/project/83238d7b-4589-426b-bbdb-005fdb31c822) aloja Supabase Auth y PostgreSQL. La app usa el dominio público del servicio Auth directamente. El repositorio solo incluye su URL pública. Para cambiarla, copia `.env.example` a `.env.local` y modifica `EXPO_PUBLIC_RAILWAY_AUTH_URL`. El formulario existente también admite un proyecto de Supabase gestionado si defines sus dos variables originales.


### Correo de registro y recuperación

En Railway, abre el servicio **Supabase Auth** y configura las variables SMTP del proveedor: `GOTRUE_SMTP_HOST`, `GOTRUE_SMTP_PORT`, `GOTRUE_SMTP_USER`, `GOTRUE_SMTP_PASS` y `GOTRUE_SMTP_ADMIN_EMAIL` (remitente verificado). Guarda la contraseña SMTP como variable sellada del servicio. Comprueba que el plan de Railway permite conexiones salientes al puerto SMTP elegido.

La página de cuenta se despliega en el servicio **cuenta-movil** y su código está en **backend/cuenta-movil.js**. Supabase Auth envía el enlace de confirmación o recuperación. El usuario abre el enlace en el navegador y luego vuelve a la app. La prueba de entrega necesita el proveedor SMTP y un buzón de prueba.

## Estructura

| Ruta | Responsabilidad |
| --- | --- |
| App.tsx | Pantalla inicial, ventana de cuenta y estado de sesión |
| src/features/map/MapScreen.tsx | Mapa nativo y marcador de destino |
| src/features/map/bogota.ts | Centro y escala iniciales de la ciudad |
| src/screens/LoginScreen.tsx | Acceso con correo y contraseña |
| src/screens/HomeScreen.tsx | Cuenta y cierre de sesión |
| src/services/auth.ts | Cliente de autenticación |
| src/components y src/theme.ts | Botón, colores y tipografía |

## Verificar en un teléfono

1. Abre la app. Comprueba que aparece Bogotá sin una solicitud de ubicación.
2. Desplázate y haz zoom. Escribe un destino en «Planea tu viaje».
3. Abre el login y vuelve al mapa. Prueba iniciar y cerrar sesión con un usuario confirmado.

Ejecuta `pnpm run typecheck` después de instalar las dependencias.
