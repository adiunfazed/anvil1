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
        theme_color: '#0D0C0B',
        background_color: '#0D0C0B',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        // /__/auth/* and /__/firebase/* are Firebase's sign-in pages (proxied on Render). The
        // service worker must never answer them with the cached app, or sign-in silently fails.
        navigateFallbackDenylist: [/^\/__\//],
        runtimeCaching: [
          {
            // Pose model + wasm, cached after first camera use so camera mode works offline afterwards.
            urlPattern: /^https:\/\/(cdn\.jsdelivr\.net|storage\.googleapis\.com)\/.*/,
            handler: 'CacheFirst',
            options: { cacheName: 'pose-assets', expiration: { maxEntries: 20 } },
          },
        ],
      },
    }),
  ],
  test: { include: ['src/lib/**/*.test.ts'] },
} as any);
