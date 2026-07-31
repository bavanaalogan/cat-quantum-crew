import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';

// https://vitejs.dev/config/
export default defineConfig({
  // getUserMedia (the QR camera scanner) only works in a "secure context" —
  // https, or localhost. Phones on the LAN load this over a plain IP, so a
  // (self-signed, dev-only) cert is required for the camera to work at all.
  plugins: [react(), basicSsl()],
  server: {
    port: 5174,
    host: true,
    // Proxy API calls server-side so the browser only ever talks to this
    // same HTTPS origin — sidesteps both CORS and HTTPS-page-calling-HTTP
    // (mixed content) restrictions that would otherwise block every request
    // once this dev server is serving over https.
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
});
