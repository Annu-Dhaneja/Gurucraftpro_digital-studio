import path from 'path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/unit/**/*.test.ts?(x)', 'tests/export/**/*.test.ts?(x)', 'tests/integration/**/*.test.ts?(x)'],
    testTimeout: 60000,
    hookTimeout: 60000,
  },
});
