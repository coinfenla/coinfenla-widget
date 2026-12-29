import { defineConfig } from 'vitest/config';

export default defineConfig({
  // What scripts/build.mjs writes in: the files with a drawing of their own, and their hashes.
  define: { FILES: JSON.stringify({ chart: ['test-chart.js', 'sha384-chart'], coin: ['test-coin.js', 'sha384-coin'] }) },
  test: {
    environment: 'happy-dom',
    include: ['test/*.test.ts'],
    setupFiles: ['test/setup.ts'],
    restoreMocks: true,
    unstubGlobals: true,
  },
});
