import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// `npm start` sends the same security headers as a published copy would, so tests check the real rules.
const rules = JSON.parse(readFileSync('vercel.json', 'utf8')).headers[0].headers as { key: string; value: string }[];

export default defineConfig({
  base: './',
  plugins: [react()],
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  worker: { format: 'es' },
  build: { target: 'es2022', sourcemap: false, license: { fileName: 'licenses.md' } },
  preview: { headers: Object.fromEntries(rules.map((h) => [h.key, h.value])) },
  test: { include: ['src/**/*.test.ts'] },
});
