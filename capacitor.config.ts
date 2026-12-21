import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.daggerknife.seguimientopanol',
  appName: 'Mi Pañol',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
  },
  plugins: {
    CapacitorUpdater: {
      // Modo self-hosted manual controlado por src/services/updateService.ts (GitHub Releases, $0)
      autoUpdate: false,
      statsUrl: '',
      resetWhenUpdate: true,
      autoDeleteFailed: true,
      autoDeletePrevious: true,
      responseTimeout: 30,
    },
  },
};

export default config;
