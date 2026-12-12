import react from '@vitejs/plugin-react';
import { defineProject } from 'vitest/config';

export default defineProject({
  resolve: {
    alias: { '@': new URL('./src', import.meta.url).pathname },
  },
  plugins: [react()],
  test: {
    name: 'web',
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test/setup.ts'],
    // Screen tests wait on live queries and a debounced replan; see src/test/setup.ts.
    testTimeout: 15000,
  },
});
