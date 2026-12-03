const fs = require('node:fs/promises');
const path = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

const workManagerRules = [
  '# Keep the constructors used by Room and WorkManager on Expo SDK 58 (expo/expo#51337).',
  '-keep class * extends androidx.room.RoomDatabase { <init>(); }',
  '-keep class * extends androidx.work.InputMerger { <init>(); }',
].join('\n');

function keepWorkManagerConstructors(config) {
  return withDangerousMod(config, ['android', async mod => {
    const rulesFile = path.join(mod.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
    const rules = await fs.readFile(rulesFile, 'utf8');
    if (!rules.includes(workManagerRules)) {
      await fs.appendFile(rulesFile, '\n' + workManagerRules + '\n');
    }
    return mod;
  }]);
}

module.exports = ({ config }) => {
  const mapsKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY?.trim();
  if (process.env.EAS_BUILD_PLATFORM === 'android' && !mapsKey) {
    throw new Error('Falta GOOGLE_MAPS_ANDROID_API_KEY para Android. Configúrala en las variables del entorno de EAS antes de compilar.');
  }
  return keepWorkManagerConstructors({
    ...config,
    plugins: [
      ...(config.plugins ?? []),
      ['react-native-maps', mapsKey ? { androidGoogleMapsApiKey: mapsKey } : {}],
    ],
    ios: {
      ...config.ios,
      infoPlist: {
        ...config.ios?.infoPlist,
        NSLocationWhenInUseUsageDescription: 'Taller usa tu ubicación para centrar el mapa cuando lo solicitas.',
      },
    },
  });
};
