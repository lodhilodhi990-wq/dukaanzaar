import fs from 'fs';
import path from 'path';

const root = process.cwd();
const outDir = path.join(root, 'firebase-public');
const nextPagesDir = path.join(root, '.next', 'server', 'pages');
const nextStaticDir = path.join(root, '.next', 'static');
const publicDir = path.join(root, 'public');

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const pagesToCopy = [
  'index.html',
  'saas.html',
  'admin.html',
  'merchant.html',
  'supplier.html',
  'pricing.html',
  'download.html',
  'features.html',
  'businesses.html',
  'screenshots.html',
  'help.html',
  'privacy.html',
  'terms.html',
  '404.html'
];

let copiedCount = 0;
for (const file of pagesToCopy) {
  const src = path.join(nextPagesDir, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(outDir, file));
    copiedCount += 1;
  }
}

if (copiedCount === 0) {
  throw new Error('Missing Next.js static HTML pages in .next/server/pages. Run npm run build first.');
}

if (fs.existsSync(nextStaticDir)) {
  const destStatic = path.join(outDir, '_next', 'static');
  fs.mkdirSync(path.dirname(destStatic), { recursive: true });
  fs.cpSync(nextStaticDir, destStatic, { recursive: true });
}

if (fs.existsSync(publicDir)) {
  fs.cpSync(publicDir, outDir, {
    recursive: true,
    filter: (src) => {
      const normalized = src.replace(/\\/g, '/');
      return !normalized.endsWith('.apk') && !normalized.endsWith('.aab') && !normalized.endsWith('/downloads');
    }
  });
}

console.log(`Firebase Hosting bundle prepared at ${outDir} (${copiedCount} pages copied).`);
