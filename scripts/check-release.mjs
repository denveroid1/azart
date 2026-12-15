// check-release.mjs — validate the AZart release tree. No dependencies; plain Node.
// Usage:
//   node scripts/check-release.mjs            — validate the working tree (.)
//   node scripts/check-release.mjs <directory> — validate a directory
//   node scripts/check-release.mjs --zip <file.zip> — validate an archive (filenames + contents
//     of key files; ZIP is read directly without extraction or external utilities)
// Checks:
//   - all required files are present
//   - package-lock.json is required so release installs use the exact dependency tree;
//   - no *_N.* duplicates (environment artifacts that must not enter a release);
//   - no *.zip files or real .env files in the tree (only .env.example);
//   - version is consistent across src/version.ts <-> CHANGELOG <-> README;
//   - .env.example contains no secrets (no JWTs/keys such as sbp_...);
//   - supabase.sql is canonical (required markers are present).
// Exit code: 0 = OK, 1 = errors found (the list is printed).
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';

const REQUIRED = [
  'README.md',
  'CHANGELOG.md',
  'VERSION',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'tsconfig.node.json',
  'vite.config.ts',
  'wrangler.jsonc',
  'index.html',
  '.env.example',
  '.gitignore',
  '.prettierrc',
  '.prettierignore',
  'eslint.config.js',
  'supabase.sql',
  'src/version.ts',
  'src/App.tsx',
  'src/main.tsx',
  'src/data/works/api/client.ts',
  'src/data/works/api/load.ts',
  'src/data/works/api/mutations.ts',
  'src/data/works/api/files.ts',
  'src/shared/core/config.ts',
  'src/shared/core/errors.ts',
  'src/data/supabase/cast.ts',
  'src/data/works/storagePaths.ts',
  'src/data/works/storageCleanup.ts',
  'src/data/settings/settings.ts',
  'src/shared/lib/youtube.ts',
  'src/shared/lib/slug.ts',
  'src/data/supabase/supabaseClient.ts',
  'src/features/orders/turnstile.ts',
  'src/features/gallery/WorkDetailModal.tsx',
  'src/features/admin/AdminPanel.tsx',
  'src/features/admin/works/WorkFormModal.tsx',
  'src/useDeepLink.ts',
  'src/shared/lib/image.ts',
  'src/data/works/form.ts',
  'src/shared/routing/router.ts',
  'src/data/works/sort.ts',
  'src/shared/i18n/i18n.ts',
  'src/shared/core/types.ts',
  'scripts/check-csp-host.mjs',
  'scripts/check-architecture.mjs',
  'scripts/check-release.mjs',
  'scripts/release.sh',
  'src/features/admin/auth/LoginForm.tsx',
  'src/features/admin/works/WorksTab.tsx',
  'src/features/admin/orders/OrdersTab.tsx',
  'src/features/admin/orders/OrderDetailModal.tsx',
  'src/features/admin/orders/OrderBulkBar.tsx',
  'src/features/admin/settings/SettingsTab.tsx',
  'src/features/admin/works/workUpload.ts',
  'src/deepLinkLogic.ts',
  'src/features/admin/works/workUpload.test.ts',
  'src/deepLinkLogic.test.ts',
  'src/features/orders/orderSubmit.ts',
  'src/features/orders/orderSubmit.test.ts',
  '.github/workflows/ci.yml',
  'supabase/functions/send-order-email/index.ts',
  'supabase/functions/describe-artwork/index.ts',
  'supabase/functions/cleanup-storage-orphans/index.ts',
];

const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', '.wrangler']);
const errors = [];
const fail = (msg) => errors.push(msg);

function isDup(name) {
  const base = name.split('/').pop();
  const stem = base.replace(/\.[^.]*$/, '');
  return /_\d+$/.test(stem);
}

function readZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('End Of Central Directory not found — not a zip');
  const total = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  const entries = new Map();
  for (let k = 0; k < total; k++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) throw new Error('corrupt central directory');
    const method = buf.readUInt16LE(off + 10);
    const compSize = buf.readUInt32LE(off + 20);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const localOff = buf.readUInt32LE(off + 42);
    const name = buf.toString('utf8', off + 46, off + 46 + nameLen);
    entries.set(name, { method, compSize, localOff });
    off += 46 + nameLen + extraLen + commentLen;
  }
  const get = (name) => {
    const e = entries.get(name);
    if (!e) return null;
    if (buf.readUInt32LE(e.localOff) !== 0x04034b50)
      throw new Error('corrupt local header: ' + name);
    const nameLen = buf.readUInt16LE(e.localOff + 26);
    const extraLen = buf.readUInt16LE(e.localOff + 28);
    const start = e.localOff + 30 + nameLen + extraLen;
    const raw = buf.subarray(start, start + e.compSize);
    if (e.method === 0) return raw.toString('utf8');
    if (e.method === 8) return inflateRawSync(raw).toString('utf8');
    throw new Error('unsupported compression method in ' + name);
  };
  return { names: [...entries.keys()], get };
}

function readTree(dir) {
  const out = new Map();
  const walk = (d, prefix) => {
    for (const e of readdirSync(d)) {
      const full = join(d, e);
      const rel = prefix ? prefix + '/' + e : e;
      if (statSync(full).isDirectory()) {
        if (!SKIP_DIRS.has(e)) walk(full, rel);
      } else {
        out.set(rel, () => readFileSync(full, 'utf8'));
      }
    }
  };
  walk(dir, '');
  return {
    names: [...out.keys()],
    get: (n) => {
      const f = out.get(n);
      return f ? f() : null;
    },
  };
}

function run(tree, label) {
  for (const req of REQUIRED) {
    if (!tree.names.includes(req)) fail('required file missing: ' + req);
  }
  for (const n of tree.names) {
    if (isDup(n)) fail('duplicate *_N file: ' + n);
    if (n.endsWith('.zip')) fail('archive inside the tree: ' + n);
    const baseName = n.split('/').pop();
    if (baseName === '.env' || (baseName.startsWith('.env.') && baseName !== '.env.example')) {
      fail(
        'real environment file in the tree — only .env.example is allowed. Remove it from the release directory and check again, or check the archive instead: node scripts/check-release.mjs --zip AZart-vX.Y.Z.zip',
      );
    }
  }
  const versionSrc = tree.get('src/version.ts');
  const m = versionSrc && versionSrc.match(/APP_VERSION\s*=\s*'([^']+)'/);
  const version = m ? m[1] : null;
  if (!version) fail('APP_VERSION not found in src/version.ts');
  if (version) {
    const cl = tree.get('CHANGELOG.md') || '';
    if (!cl.includes('## ' + version)) fail('CHANGELOG has no entry ## ' + version);
    const rm = tree.get('README.md') || '';
    if (!rm.includes('(v' + version + ')')) fail('README does not contain (v' + version + ')');
    const vf = (tree.get('VERSION') || '').trim();
    if (vf !== version) fail('VERSION (' + vf + ') does not match ' + version);
  }
  const envExample = tree.get('.env.example') || '';
  if (/eyJ[A-Za-z0-9_-]{10,}/.test(envExample) || /sbp_[A-Za-z0-9]{10,}/.test(envExample)) {
    fail('.env.example contains a value that looks like a secret');
  }
  const sql = tree.get('supabase.sql') || '';
  for (const marker of [
    'create table if not exists gallery',
    'save_work_with_images',
    'idempotency_key',
  ]) {
    if (!sql.includes(marker)) fail('supabase.sql is missing marker: ' + marker);
  }
  if (errors.length) {
    console.error('check-release: FAIL (' + label + '), ' + errors.length + ' errors:');
    for (const e of errors) console.error('  - ' + e);
    process.exit(1);
  }
  console.log(
    'check-release: OK (' + label + ', ' + tree.names.length + ' files, version ' + version + ')',
  );
}

const args = process.argv.slice(2);
if (args[0] === '--zip') {
  const buf = readFileSync(args[1]);
  run(readZip(buf), 'zip ' + args[1]);
} else {
  const dir = args[0] || '.';
  if (!existsSync(dir)) {
    console.error('check-release: directory not found: ' + dir);
    process.exit(1);
  }
  run(readTree(dir), 'directory ' + dir);
}
