import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ninefoldlegends.prototype',
  appName: 'Ninefold Legends',
  webDir: 'dist',
  android: {
    backgroundColor: '#07070c',
    allowMixedContent: false,
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
