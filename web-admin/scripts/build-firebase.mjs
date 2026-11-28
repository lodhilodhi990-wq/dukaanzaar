import fs from 'fs';
import path from 'path';

const root = process.cwd();
const outDir = path.join(root, 'firebase-public');
const nextPagesDir = path.join(root, '.next', 'server', 'pages');
const nextStaticDir = path.join(root, '.next', 'static');

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

// Firebase Hosting serves ONLY the SaaS Management Panel (protected by Firebase Gmail AuthGate).
// Public landing pages and APK downloads are served exclusively on Vercel.
const saasHtml = path.join(nextPagesDir, 'saas.html');
if (!fs.existsSync(saasHtml)) {
  throw new Error('Missing .next/server/pages/saas.html. Run npm run build first.');
}

fs.copyFileSync(saasHtml, path.join(outDir, 'index.html'));
fs.copyFileSync(saasHtml, path.join(outDir, 'saas.html'));

const notFoundHtml = path.join(nextPagesDir, '404.html');
if (fs.existsSync(notFoundHtml)) {
  fs.copyFileSync(notFoundHtml, path.join(outDir, '404.html'));
}

// Copy _next/static assets needed by the SaaS Panel
const destStatic = path.join(outDir, '_next', 'static');
fs.mkdirSync(path.dirname(destStatic), { recursive: true });
fs.cpSync(nextStaticDir, destStatic, { recursive: true });

console.log('Firebase Hosting SaaS-only bundle prepared at:', outDir);
