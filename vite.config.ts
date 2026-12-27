import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

// `npm start` sends the same security headers as a published copy would, so tests check the real rules.
const rules = JSON.parse(readFileSync('vercel.json', 'utf8')).headers[0].headers as { key: string; value: string }[];

/** Fills credits.html from docs/photo-credits.md, so there is one list, and ships the database engine's licence. */
function credits(): Plugin {
  const safe = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const link = (cell: string) => {
    const [, text, url] = /^\[(.+)\]\((https?:\/\/\S+)\)$/.exec(cell) ?? [];
    if (!text || !url) throw new Error(`photo-credits.md: not a link: ${cell}`);
    return `<a href="${safe(url)}">${safe(text)}</a>`;
  };
  const photo = (row: string) => {
    const [file = '', shows = '', author = '', source = '', licence = '', changes = ''] = row.split('|').slice(1).map((c) => c.trim());
    return `<li><img src="./meals/${safe(file)}" alt="" width="76" height="76" loading="lazy"><p><strong>${safe(shows)}</strong>
      <span>By ${safe(author)}, ${link(licence)}</span> <span>${link(source)} (${safe(changes)})</span></p></li>`;
  };
  return {
    name: 'credits',
    transformIndexHtml(html) {
      if (!html.includes('<!-- photos -->')) return html;
      const rows = readFileSync('docs/photo-credits.md', 'utf8').split(/\r?\n/).filter((line) => /^\| \S+\.webp /.test(line));
      return html.replace('<!-- photos -->', () => rows.map(photo).join('\n      '));
    },
    generateBundle() {
      const parts = { PGlite: 'node_modules/@electric-sql/pglite/LICENSE', PostgreSQL: 'docs/postgresql-licence.txt' };
      const source = Object.entries(parts).map(([name, file]) => `${name}\n\n${readFileSync(file, 'utf8')}`).join('\n\n');
      this.emitFile({ type: 'asset', fileName: 'licenses-database.txt', source });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), credits()],
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  worker: { format: 'es' },
  build: { target: 'es2022', sourcemap: false, license: { fileName: 'licenses.txt' }, rolldownOptions: { input: ['index.html', 'credits.html'] } },
  preview: { headers: Object.fromEntries(rules.map((h) => [h.key, h.value])) },
  test: { include: ['src/**/*.test.ts'] },
});
