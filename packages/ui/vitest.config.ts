import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'ui',
    environment: 'node',
    // Keep CSS contents (Vitest empties CSS by default), so tokens.css?raw can be read.
    css: true,
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
