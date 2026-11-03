import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'ANVIL',
        short_name: 'ANVIL',
        description: 'Log every set. Watch the numbers go up.',
        theme_color: '#000000',
        background_color: '#000000',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // long-press the app icon (Android, Chrome and Samsung Internet; iPhone doesn't offer these for web apps)
        shortcuts: [
          { name: 'Start today’s workout', short_name: 'Start workout', url: '/?go=start', icons: [{ src: 'shortcuts/start.png', sizes: '192x192', type: 'image/png' }] },
          { name: 'Log food', short_name: 'Log food', url: '/?go=food', icons: [{ src: 'shortcuts/food.png', sizes: '192x192', type: 'image/png' }] },
          { name: 'Add a glass of water', short_name: 'Add water', url: '/?go=water', icons: [{ src: 'shortcuts/water.png', sizes: '192x192', type: 'image/png' }] },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // the camera counter's pack (~20 MB) is cached on first use by the app itself, never precached
        globIgnores: ['pose/**'],
        // training reminders: push and notification-click handlers (public/push-sw.js)
        importScripts: ['push-sw.js'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        // /__/auth/* and /__/firebase/* are Firebase's sign-in pages (proxied on Render). The
        // service worker must never answer them with the cached app, or sign-in silently fails.
        navigateFallbackDenylist: [/^\/__\//],
        // the tracker's small loader script, so Hands-free also starts offline after the first time
        runtimeCaching: [{ urlPattern: /\/pose\/wasm\/.*\.js$/, handler: 'CacheFirst', options: { cacheName: 'pose-assets' } }],
      },
    }),
  ],
  test: { include: ['src/lib/**/*.test.ts'] },
} as any);
