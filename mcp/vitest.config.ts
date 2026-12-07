import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    // NOTE: the stdio tests start Node; 5 s was too tight on a busy machine.
    testTimeout: 20_000,
  },
});
