import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const versione = new Date().toISOString().slice(0, 16).replace('T', ' ');

export default defineConfig({
  // percorsi relativi: l'app funziona in qualsiasi sotto-cartella (es. GitHub Pages /nome-repo/)
  base: './',
  define: { __VERSIONE__: JSON.stringify(versione) },
  build: { chunkSizeWarningLimit: 1000 },
  plugins: [
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icone/*'],
      manifest: {
        name: 'GTA VI Tracker',
        short_name: 'GTA VI Tracker',
        description: 'Mappa personale di missioni, attività e negozi di GTA VI',
        lang: 'it',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#0b0d12',
        theme_color: '#0b0d12',
        icons: [
          { src: 'icone/icona-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone/icona-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icone/icona-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // l'app (html, js, css, icone, info mappa) viene salvata subito per l'uso offline
        globPatterns: ['**/*.{js,css,html,webmanifest,svg,json}', 'icone/*.png'],
        globIgnores: ['map/tiles/**'],
        navigateFallback: 'index.html',
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        runtimeCaching: [
          {
            // tile e immagine della mappa: salvate man mano che le guardi
            urlPattern: ({ url }) => /\/map\/.+\.(webp|jpe?g|png)$/i.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'mappa',
              expiration: { maxEntries: 20000, purgeOnQuotaError: false },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => /\/screenshot\//.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'screenshot', expiration: { maxEntries: 500 }, cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
});
