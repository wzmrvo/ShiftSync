import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const mobileRoot = path.resolve(__dirname, '..');
const distDir = path.join(mobileRoot, 'dist');

// 1. Clean old dist directory
if (fs.existsSync(distDir)) {
  fs.rmSync(distDir, { recursive: true, force: true });
}

// 2. Run Expo web export
console.log('Running Expo web export...');
const isWin = process.platform === 'win32';
const res = spawnSync(
  isWin ? 'npx.cmd' : 'npx',
  ['expo', 'export', '--platform', 'web', '--output-dir', 'dist', '--max-workers', '2'],
  {
    cwd: mobileRoot,
    stdio: 'inherit',
    shell: isWin,
  },
);

if (res.status !== 0) {
  throw new Error(`expo export failed with exit code ${res.status ?? 'unknown'}`);
}

// 2b. Rename dist/assets/node_modules -> dist/assets/vendor (and @expo -> at-expo)
// Netlify Drop ignores directories named node_modules during drag-and-drop uploads.
const nmDir = path.join(distDir, 'assets', 'node_modules');
const vendorDir = path.join(distDir, 'assets', 'vendor');
if (fs.existsSync(nmDir)) {
  fs.renameSync(nmDir, vendorDir);
}
const atExpoDir = path.join(vendorDir, '@expo');
const atExpoRenamed = path.join(vendorDir, 'at-expo');
if (fs.existsSync(atExpoDir)) {
  fs.renameSync(atExpoDir, atExpoRenamed);
}

function rewriteAssetRefs(dir) {
  let updated = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      updated += rewriteAssetRefs(full);
      continue;
    }
    if (!/\.(js|css|html)$/i.test(entry.name)) continue;
    const content = fs.readFileSync(full, 'utf8');
    if (!content.includes('/assets/node_modules/')) continue;
    const next = content
      .replaceAll('/assets/node_modules/@expo/', '/assets/vendor/at-expo/')
      .replaceAll('/assets/node_modules/', '/assets/vendor/');
    fs.writeFileSync(full, next, 'utf8');
    updated++;
  }
  return updated;
}
const rewrittenCount = rewriteAssetRefs(distDir);
console.log(`Rewrote asset paths in ${rewrittenCount} file(s) (node_modules -> vendor).`);

// 3. Patch dist/index.html with iOS/PWA meta tags, safe-area styles, and SW registration
const indexPath = path.join(distDir, 'index.html');
if (!fs.existsSync(indexPath)) {
  throw new Error('Missing dist/index.html after expo export.');
}

let html = fs.readFileSync(indexPath, 'utf8');

// Ensure viewport-fit=cover for iOS notch / Dynamic Island / home indicator
if (/name="viewport"/i.test(html)) {
  html = html.replace(
    /<meta\s+name="viewport"\s+content="([^"]*)"\s*\/?>/i,
    (_m, content) => {
      const next = /viewport-fit=/i.test(content) ? content : `${content}, viewport-fit=cover`;
      return `<meta name="viewport" content="${next}" />`;
    },
  );
} else {
  html = html.replace(
    '</head>',
    '  <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover" />\n</head>',
  );
}

const pwaHead = [
  '  <meta name="theme-color" content="#F7F6F2" media="(prefers-color-scheme: light)" />',
  '  <meta name="theme-color" content="#0E0F11" media="(prefers-color-scheme: dark)" />',
  '  <meta name="apple-mobile-web-app-capable" content="yes" />',
  '  <meta name="mobile-web-app-capable" content="yes" />',
  '  <meta name="apple-mobile-web-app-status-bar-style" content="default" />',
  '  <meta name="apple-mobile-web-app-title" content="ShiftSync" />',
  '  <link rel="manifest" href="/manifest.json" />',
  '  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />',
  '  <style>',
  '    html, body { background-color: #F7F6F2; overscroll-behavior: none; }',
  '    @media (prefers-color-scheme: dark) { html, body { background-color: #0E0F11; } }',
  '    body { padding-top: env(safe-area-inset-top); padding-bottom: env(safe-area-inset-bottom); }',
  '  </style>',
].join('\n');

html = html.replace('</head>', `${pwaHead}\n</head>`);

const swScript = [
  '  <script>',
  "    if ('serviceWorker' in navigator) {",
  "      window.addEventListener('load', function () {",
  "        navigator.serviceWorker.register('/sw.js').catch(function () {});",
  '      });',
  '    }',
  '  </script>',
].join('\n');

html = html.replace('</body>', `${swScript}\n</body>`);
fs.writeFileSync(indexPath, html, 'utf8');

// 4. Recursively collect precache URLs
function collectFiles(dir, baseDir = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFiles(full, baseDir));
      continue;
    }
    const rel = path.relative(baseDir, full).replace(/\\/g, '/');
    if (
      rel === '_redirects' ||
      rel === '_headers' ||
      rel === 'sw.js' ||
      rel === 'metadata.json' ||
      rel.endsWith('.map')
    ) {
      continue;
    }
    out.push(`/${rel}`);
  }
  return out;
}

const assets = collectFiles(distDir).sort();
const precacheUrls = ['/', ...assets];

// 5. Compute deterministic cache version hash
const hash = crypto.createHash('sha256');
hash.update(precacheUrls.join('\n'));
hash.update(html);
const cacheVersion = hash.digest('hex').slice(0, 12);

// 6. Patch dist/sw.js
const swPath = path.join(distDir, 'sw.js');
if (!fs.existsSync(swPath)) {
  throw new Error('Missing dist/sw.js (expected to be copied from mobile/public/sw.js).');
}
let sw = fs.readFileSync(swPath, 'utf8');
sw = sw.replace('__CACHE_VERSION__', cacheVersion);
sw = sw.replace('__PRECACHE_URLS__', JSON.stringify(precacheUrls, null, 2));
fs.writeFileSync(swPath, sw, 'utf8');

// 7. Verify key files exist
const requiredFiles = [
  'index.html',
  'manifest.json',
  'sw.js',
  '_redirects',
  '_headers',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
];

for (const req of requiredFiles) {
  if (!fs.existsSync(path.join(distDir, req))) {
    throw new Error(`Missing required PWA output file: dist/${req}`);
  }
}

const wasmFiles = assets.filter((u) => u.endsWith('.wasm'));
const jsFiles = assets.filter((u) => u.endsWith('.js'));
if (jsFiles.length === 0) {
  throw new Error('No JS bundles found in dist/.');
}
if (fs.existsSync(path.join(distDir, 'assets', 'node_modules'))) {
  throw new Error('dist/assets/node_modules still exists after vendor rename.');
}
const webJsDir = path.join(distDir, '_expo', 'static', 'js', 'web');
if (fs.existsSync(webJsDir)) {
  for (const name of fs.readdirSync(webJsDir)) {
    if (!name.endsWith('.js')) continue;
    const body = fs.readFileSync(path.join(webJsDir, name), 'utf8');
    if (body.includes('/assets/node_modules/')) {
      throw new Error(`Found leftover /assets/node_modules/ reference in ${name}`);
    }
  }
}
if (!wasmFiles.some((u) => u.startsWith('/assets/vendor/'))) {
  throw new Error('Expected at least one .wasm file under /assets/vendor/.');
}

console.log('');
console.log(`ShiftSync web/PWA build ready: ${distDir}`);
console.log(`  Cache version : shiftsync-${cacheVersion}`);
console.log(`  Precached URLs: ${precacheUrls.length}`);
console.log(`  JS bundles    : ${jsFiles.length}`);
console.log(`  WASM files    : ${wasmFiles.length}`);
if (wasmFiles.length > 0) {
  console.log(`    ${wasmFiles.join(', ')}`);
}
