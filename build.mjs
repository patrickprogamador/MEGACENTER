import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist/assets', { recursive: true });

cpSync('public', 'dist', { recursive: true });

await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  sourcemap: false,
  format: 'iife',
  target: ['es2022'],
  outfile: 'dist/assets/app.js'
});

await build({
  entryPoints: ['src/styles.css'],
  bundle: false,
  minify: true,
  sourcemap: false,
  outfile: 'dist/assets/app.css'
});

const jsHash = createHash('sha256').update(readFileSync('dist/assets/app.js')).digest('hex').slice(0, 8);
const cssHash = createHash('sha256').update(readFileSync('dist/assets/app.css')).digest('hex').slice(0, 8);

const html = readFileSync('src/index.html', 'utf8')
  .replace('/assets/app.css', `/assets/app.css?v=${cssHash}`)
  .replace('/assets/app.js', `/assets/app.js?v=${jsHash}`);

writeFileSync('dist/index.html', html, 'utf8');
