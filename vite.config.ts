import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset paths, so dist/ can be served from any folder.
  base: './',
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
