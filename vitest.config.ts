import { defineConfig } from 'vitest/config';

// One Vitest run for the whole workspace. Each package has its own project config.
export default defineConfig({
  test: {
    projects: ['apps/web/vitest.config.ts', 'packages/ui/vitest.config.ts'],
  },
});
