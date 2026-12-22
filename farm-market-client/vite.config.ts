import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    include: ['src/**/*.test.tsx'],
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    restoreMocks: true,
    coverage: {
      include: ['src/**/*.{ts,tsx}'],
      // The canvas and the scroll animations need a real browser. Playwright covers those pages.
      exclude: ['src/test/**', 'src/main.tsx', 'src/lib/landingMotion.ts', 'src/lib/canvas.ts', 'src/lib/turn.ts'],
      thresholds: { statements: 86, branches: 75, functions: 84, lines: 88 },
    },
  },
});
