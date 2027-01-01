import { defineConfig } from 'vitest/config';

// Firestore Security Rules tests — run via `npm run test:rules`, which starts
// the Firestore emulator first.
export default defineConfig({
  test: {
    include: ['tests/rules/**/*.test.ts'],
    environment: 'node',
    testTimeout: 20000,
    hookTimeout: 30000,
    fileParallelism: false,
  },
});
