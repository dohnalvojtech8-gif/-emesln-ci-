import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

import pkg from '../package.json' with { type: 'json' };

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Náš domov',
        short_name: 'Náš domov',
        description: 'Společná správa domácnosti, financí a komunikace',
        lang: 'cs',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#0b0c10',
        theme_color: '#0b0c10',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Data z databáze se nikdy neukládají do mezipaměti, musí být vždy aktuální a soukromá.
        // Ukládá se jen model na rozpoznávání produktů, aby se nestahoval pokaždé znovu.
        runtimeCaching: [
          { urlPattern: ({ url, sameOrigin }) => sameOrigin && /\/models\/|vision_wasm/.test(url.pathname), handler: 'CacheFirst', options: { cacheName: 'rozpoznavani', expiration: { maxEntries: 8 } } },
        ],
        globIgnores: ['**/vision_wasm*', '**/models/**', '**/pdfmake*', '**/Roboto*'],
        importScripts: ['push-sw.js'],
      },
    }),
  ],
  server: { port: 5173 },
  test: {
    environment: 'jsdom',
    css: false,
    // Testy komponent nikam nevolají, jen potřebují platně vypadající nastavení.
    env: { VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_PUBLISHABLE_KEY: 'jen-pro-testy' },
  },
});
