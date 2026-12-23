import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'br.com.nutrivision.app',
  appName: 'FITOOD',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
};

export default config;
