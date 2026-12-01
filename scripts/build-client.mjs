// Builds the React app into client/dist.
// Uses Vite when client dependencies are installed; otherwise falls back to esbuild
// (bundled with many Node toolchains) so a build is always possible.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const client = path.join(root, 'client');
const dist = path.join(client, 'dist');

const hasPrebuilt = fs.existsSync(path.join(dist, 'index.html'));
const tryRun = (cmd) => { try { execSync(cmd, { cwd: client, stdio: 'inherit' }); return true; } catch { return false; } };

// 1) Normal path: Vite (installs client deps on first build, e.g. on Hostinger)
if (!process.env.SKIP_VITE) {
  if (!fs.existsSync(path.join(client, 'node_modules', 'vite'))) tryRun('npm install --no-audit --no-fund');
  if (fs.existsSync(path.join(client, 'node_modules', 'vite')) && tryRun('npx vite build')) process.exit(0);
  console.warn('[build] Vite build unavailable, trying esbuild fallback…');
}

let esbuild;
for (const p of [process.env.ESBUILD_PATH, 'esbuild', '/opt/npm-tools/node_modules/esbuild/lib/main.js'].filter(Boolean)) {
  try { esbuild = (await import(p)).default || (await import(p)); break; } catch { /* try next */ }
}
if (!esbuild) {
  // 3) Last resort: keep the prebuilt app that ships in client/dist
  if (hasPrebuilt) { console.warn('[build] No bundler available — using the prebuilt client/dist.'); process.exit(0); }
  console.error('No bundler found. Run `cd client && npm install`, then `npm run build`.');
  process.exit(1);
}
const nodePaths = [path.join(client, 'node_modules'), execSync('npm root -g').toString().trim()];
fs.rmSync(path.join(dist, 'assets'), { recursive: true, force: true });
fs.mkdirSync(path.join(dist, 'assets'), { recursive: true });
const result = await esbuild.build({
  entryPoints: [path.join(client, 'src', 'main.jsx')],
  bundle: true, minify: true, format: 'esm', target: ['es2020'], jsx: 'automatic',
  outdir: path.join(dist, 'assets'), entryNames: 'app-[hash]', assetNames: '[name]-[hash]',
  nodePaths, define: { 'process.env.NODE_ENV': '"production"' }, metafile: true, logLevel: 'warning',
});
const outs = Object.keys(result.metafile.outputs).map((f) => path.basename(f));
const js = outs.find((f) => f.endsWith('.js'));
const css = outs.find((f) => f.endsWith('.css'));
let html = fs.readFileSync(path.join(client, 'index.html'), 'utf8')
  .replace('<script type="module" src="/src/main.jsx"></script>', `<script type="module" src="/assets/${js}"></script>`)
  .replace('</head>', `  <link rel="stylesheet" href="/assets/${css}" />\n  </head>`);
fs.writeFileSync(path.join(dist, 'index.html'), html);
fs.cpSync(path.join(client, 'public'), dist, { recursive: true });
console.log(`Built client/dist (${js}, ${css}) with esbuild`);
