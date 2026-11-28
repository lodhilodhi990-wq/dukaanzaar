import fs from 'fs';
import path from 'path';

const root = process.cwd();
const outDir = path.join(root, 'firebase-public');
const nextPagesDir = path.join(root, '.next', 'server', 'pages');
const nextStaticDir = path.join(root, '.next', 'static');
const publicDir = path.join(root, 'public');

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

// 1. Copy pre-rendered static HTML pages from .next/server/pages
const htmlPages = [
  'index.html',
  '404.html',
  'admin.html',
  'businesses.html',
  'download.html',
  'features.html',
  'help.html',
  'merchant.html',
  'pricing.html',
  'privacy.html',
  'screenshots.html',
  'terms.html'
];

for (const page of htmlPages) {
  const src = path.join(nextPagesDir, page);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(outDir, page));
  }
}

// 2. Copy _next/static assets
const destStatic = path.join(outDir, '_next', 'static');
fs.mkdirSync(path.dirname(destStatic), { recursive: true });
fs.cpSync(nextStaticDir, destStatic, { recursive: true });

// 3. Copy public/assets (excluding downloads/ because Firebase Spark plan forbids .apk executables)
if (fs.existsSync(publicDir)) {
  const entries = fs.readdirSync(publicDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'downloads') continue;
    fs.cpSync(path.join(publicDir, entry.name), path.join(outDir, entry.name), { recursive: true });
  }
}

console.log('Firebase Hosting bundle prepared at:', outDir);
