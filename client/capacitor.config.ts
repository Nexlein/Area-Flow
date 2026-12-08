// Capacitor configuration: the Android app wraps the mobile build (dist/mobile), never the web one.
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.areaflow.client',
  appName: 'Area-Flow',
  webDir: 'dist/mobile',
};

export default config;
