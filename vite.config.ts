import react from '@vitejs/plugin-react';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

/** A new ID for every production build, so an open app can tell a new release is live. */
const BUILD_ID = process.env.NODE_ENV === 'production' || process.argv.includes('build') ? `${pkg.version}-${Date.now().toString(36)}` : 'dev';

/**
 * Stamps each build: dist/version.json says which build is live (the app checks it to
 * offer "Relaunch"), and sw.js carries the same ID, so the service worker and its
 * caches are replaced on every release, not only when sw.js happens to change.
 */
function buildStamp(): Plugin {
  let outDir = 'dist';
  return {
    name: 'rupya-build-stamp',
    apply: 'build',
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir);
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: pkg.version, build: BUILD_ID }) });
    },
    closeBundle() {
      const file = resolve(outDir, 'sw.js');
      const sw = readFileSync(file, 'utf8');
      const marker = /const VERSION = '[^']*';/;
      if (!marker.test(sw)) throw new Error('sw.js: VERSION marker missing');
      writeFileSync(file, sw.replace(marker, `const VERSION = '${BUILD_ID}';`));
      // If the host's "every path → index.html" rewrite is missing, hosts that serve 404.html for
      // unknown paths still open the app (instead of a bare "Not Found") on refresh or a deep link.
      writeFileSync(resolve(outDir, '404.html'), readFileSync(resolve(outDir, 'index.html'), 'utf8'));
    },
  };
}

/**
 * The service worker precaches the app's own fonts, so text looks right offline from the first
 * visit. Font files get hashed names at build time, so their URLs are written into dist/sw.js.
 * Only the Latin and Latin-extended files are listed (they cover English and ₹); the rest load on
 * demand like any asset.
 */
function precacheFonts(): Plugin {
  let fonts: string[] = [];
  let outDir = 'dist';
  return {
    name: 'rupya-precache-fonts',
    apply: 'build',
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir);
    },
    generateBundle(_, bundle) {
      fonts = Object.keys(bundle)
        .filter((f) => /\/(geist|mona-sans)-latin(-ext)?-(wght|wdth)-normal-[\w-]+\.woff2$/.test(f))
        .map((f) => `/${f}`)
        .sort();
    },
    closeBundle() {
      const file = resolve(outDir, 'sw.js');
      const sw = readFileSync(file, 'utf8');
      const marker = 'const FONTS = []; // filled in at build time';
      if (!sw.includes(marker)) throw new Error('sw.js: font list marker missing');
      if (fonts.length < 4) throw new Error(`expected at least 4 font files to precache, found ${fonts.length}`);
      writeFileSync(file, sw.replace(marker, `const FONTS = ${JSON.stringify(fonts)};`));
    },
  };
}

export default defineConfig({
  plugins: [react(), precacheFonts(), buildStamp()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_BUILD__: JSON.stringify(BUILD_ID),
  },
  build: {
    sourcemap: false,
    rolldownOptions: {
      // The app, plus the public pay and status pages as their own small pages (dist/pay/, dist/s/).
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        pay: resolve(import.meta.dirname, 'pay/index.html'),
        status: resolve(import.meta.dirname, 's/index.html'),
      },
      output: {
        // Long-lived vendor chunks so app updates don't re-download the SDKs.
        codeSplitting: {
          groups: [
            // the customer's status page needs only Firebase's core and the small read-only Firestore client
            { name: 'firebase-core', test: /node_modules[\\/](@firebase[\\/](app|util|component|logger)|firebase[\\/]app)[\\/]/ },
            { name: 'firestore-lite', test: /node_modules[\\/](@firebase[\\/]firestore[\\/]dist[\\/]lite|firebase[\\/]firestore[\\/]lite)[\\/]/ },
            { name: 'firebase', test: /node_modules[\\/](@firebase|firebase)[\\/]/ },
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ },
          ],
        },
      },
    },
    chunkSizeWarningLimit: 700,
  },
});
