// Capacitor configuration of the Android client: it packages the mobile build of the same Solid code.
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'eu.epitech.areaflow.poc',
  appName: 'Area-Flow POC',
  webDir: 'dist/mobile',
  // The POC server speaks plain HTTP on the local network: the page is served as http://localhost to avoid mixed content.
  server: { androidScheme: 'http', cleartext: true },
};

export default config;
