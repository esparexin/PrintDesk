import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'packages/*/src/__tests__/**/*.test.ts',
      'frontend/src/__tests__/**/*.test.ts',
      'backend/src/__tests__/**/*.test.ts',
      'worker/src/__tests__/**/*.test.ts',
      'scripts/**/*.test.ts',
    ],
  },
});
