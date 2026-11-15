import type { CapacitorConfig } from '@capacitor/cli'

/** Android and iOS app around the same React build. Build it with `npm run build:app` (see README). */
const config: CapacitorConfig = {
  // Permanent once the app is in a store: change it only before the first upload.
  appId: 'uz.drnazirjonov.app',
  appName: 'Dr Nazirjonov',
  webDir: 'dist',
  backgroundColor: '#123b68',
  android: {
    // Plain-HTTP calls stay blocked: the real server must be on HTTPS before the app goes real.
    allowMixedContent: false,
  },
}

export default config
