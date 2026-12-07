import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const root = process.cwd();
const stageDir = path.join(root, '.firebase-saas-build');
const outDir = path.join(root, 'firebase-public');

fs.rmSync(stageDir, { recursive: true, force: true });
fs.rmSync(outDir, { recursive: true, force: true });

fs.mkdirSync(path.join(stageDir, 'src'), { recursive: true });

// Copy only shared client components, taxonomy data, firebase/api libs, and dedicated Super Admin SaaS pages
fs.cpSync(path.join(root, 'src', 'components'), path.join(stageDir, 'src', 'components'), { recursive: true });
fs.mkdirSync(path.join(stageDir, 'src', 'data'), { recursive: true });
fs.copyFileSync(path.join(root, 'src', 'data', 'businessTaxonomy.js'), path.join(stageDir, 'src', 'data', 'businessTaxonomy.js'));
fs.cpSync(path.join(root, 'src', 'lib'), path.join(stageDir, 'src', 'lib'), { recursive: true });
fs.cpSync(path.join(root, 'firebase-saas-pages'), path.join(stageDir, 'src', 'pages'), { recursive: true });

if (fs.existsSync(path.join(root, '.env'))) {
  fs.copyFileSync(path.join(root, '.env'), path.join(stageDir, '.env'));
}
fs.copyFileSync(path.join(root, 'package.json'), path.join(stageDir, 'package.json'));

// Link node_modules cleanly (junction works without admin rights on Windows)
const nodeModulesLink = path.join(stageDir, 'node_modules');
fs.symlinkSync(path.join(root, 'node_modules'), nodeModulesLink, process.platform === 'win32' ? 'junction' : 'dir');

fs.writeFileSync(
  path.join(stageDir, 'next.config.mjs'),
  `/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  images: { unoptimized: true }
};
export default nextConfig;
`
);

const nextBin = path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next');
execFileSync(process.execPath, [nextBin, 'build'], {
  cwd: stageDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    NEXT_TELEMETRY_DISABLED: '1',
    NEXT_PUBLIC_SAAS_API_ORIGIN: process.env.NEXT_PUBLIC_SAAS_API_ORIGIN || 'https://dukaanzaar.netlify.app',
    NEXT_PUBLIC_PORTAL_ORIGIN: process.env.NEXT_PUBLIC_PORTAL_ORIGIN || 'https://dukaanzaar.netlify.app'
  }
});

const exportedOut = path.join(stageDir, 'out');
if (!fs.existsSync(exportedOut)) {
  throw new Error('Static export failed: missing .firebase-saas-build/out directory.');
}

fs.cpSync(exportedOut, outDir, { recursive: true });
fs.rmSync(stageDir, { recursive: true, force: true });

console.log(`Firebase Hosting Super Admin SaaS bundle prepared cleanly at ${outDir}.`);
