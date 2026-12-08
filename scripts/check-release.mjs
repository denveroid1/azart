// check-release.mjs — проверка релизного дерева AZart. Без зависимостей, чистый Node.
// Использование:
//   node scripts/check-release.mjs            — проверить рабочее дерево (.)
//   node scripts/check-release.mjs <каталог> — проверить каталог
//   node scripts/check-release.mjs --zip <файл.zip> — проверить архив (имена + содержимое
//     ключевых файлов; zip читается напрямую, без распаковки и без внешних утилит)
// Что проверяет:
//   - все обязательные файлы на месте
//   - package-lock.json НЕ в REQUIRED: он никогда не коммитился (его нет ни в одном
//     архиве, а .gitignore его не исключает). Подтверждение: git ls-files package-lock.json
//     в репозитории — пусто. Если файл появится — вернуть его сюда. (иначе релиз молча теряет файлы —
//     так в 12.9.0 пропал supabase.sql, а .env.example/.gitignore/.prettierrc
//     отсутствовали уже на диске);
//   - нет дубликатов вида *_N.* (артефакт среды, в релиз не попадает);
//   - нет *.zip и настоящего .env в дереве (только .env.example);
//   - версия согласована: src/version.ts <-> CHANGELOG <-> README;
//   - .env.example без секретов (без JWT/ключей вида sbp_...);
//   - supabase.sql — канонический (ключевые маркеры на месте).
// Выход: 0 — OK, 1 — есть ошибки (список печатается).
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';

const REQUIRED = [
  'README.md', 'CHANGELOG.md', 'VERSION', 'package.json',
  'tsconfig.json', 'tsconfig.node.json', 'vite.config.ts', 'wrangler.jsonc',
  'index.html', '.env.example', '.gitignore', '.prettierrc', '.prettierignore',
  'eslint.config.js', 'supabase.sql',
  'src/version.ts', 'src/App.tsx', 'src/main.tsx', 'src/galleryApi.ts',
  'src/config.ts', 'src/errors.ts', 'src/cast.ts', 'src/storage.ts',
  'src/settings.ts', 'src/supabaseClient.ts', 'src/turnstile.ts', 'src/image.ts',
  'src/form.ts', 'src/router.ts', 'src/sort.ts', 'src/i18n.ts', 'src/types.ts',
  'scripts/check-csp-host.mjs', 'scripts/check-release.mjs', 'scripts/release.sh',
  'src/admin/LoginForm.tsx', 'src/admin/WorksTab.tsx', 'src/admin/OrdersTab.tsx', 'src/admin/OrderDetailModal.tsx', 'src/admin/OrderBulkBar.tsx', 'src/admin/SettingsTab.tsx',
  'src/workUpload.ts', 'src/deepLinkLogic.ts', 'src/workUpload.test.ts', 'src/deepLinkLogic.test.ts',
  'src/orderSubmit.ts', 'src/orderSubmit.test.ts', '.github/workflows/ci.yml',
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
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('не найден End Of Central Directory — не zip');
  const total = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  const entries = new Map();
  for (let k = 0; k < total; k++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) throw new Error('битый central directory');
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
    if (buf.readUInt32LE(e.localOff) !== 0x04034b50) throw new Error('битый local header: ' + name);
    const nameLen = buf.readUInt16LE(e.localOff + 26);
    const extraLen = buf.readUInt16LE(e.localOff + 28);
    const start = e.localOff + 30 + nameLen + extraLen;
    const raw = buf.subarray(start, start + e.compSize);
    if (e.method === 0) return raw.toString('utf8');
    if (e.method === 8) return inflateRawSync(raw).toString('utf8');
    throw new Error('неподдерживаемый метод сжатия в ' + name);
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
  return { names: [...out.keys()], get: (n) => { const f = out.get(n); return f ? f() : null; } };
}

function run(tree, label) {
  for (const req of REQUIRED) {
    if (!tree.names.includes(req)) fail('нет обязательного файла: ' + req);
  }
  for (const n of tree.names) {
    if (isDup(n)) fail('дубликат *_N: ' + n);
    if (n.endsWith('.zip')) fail('архив внутри дерева: ' + n);
    if (n === '.env') fail('настоящий .env в дереве — он нужен только локально, в релиз не попадает. Уберите его из каталога релиза и проверьте заново, либо проверяйте архив: node scripts/check-release.mjs --zip AZart-vX.Y.Z.zip');
  }
  const versionSrc = tree.get('src/version.ts');
  const m = versionSrc && versionSrc.match(/APP_VERSION\s*=\s*'([^']+)'/);
  const version = m ? m[1] : null;
  if (!version) fail('не нашёл APP_VERSION в src/version.ts');
  if (version) {
    const cl = tree.get('CHANGELOG.md') || '';
    if (!cl.includes('## ' + version)) fail('CHANGELOG без записи ## ' + version);
    const rm = tree.get('README.md') || '';
    if (!rm.includes('(v' + version + ')')) fail('README без (v' + version + ')');
    const vf = (tree.get('VERSION') || '').trim();
    if (vf !== version) fail('VERSION (' + vf + ') не совпадает с ' + version);
  }
  const envExample = tree.get('.env.example') || '';
  if (/eyJ[A-Za-z0-9_-]{10,}/.test(envExample) || /sbp_[A-Za-z0-9]{10,}/.test(envExample)) {
    fail('.env.example содержит похожее на секрет значение');
  }
  const sql = tree.get('supabase.sql') || '';
  for (const marker of ['create table if not exists gallery', 'save_work', 'idempotency_key']) {
    if (!sql.includes(marker)) fail('supabase.sql без маркера: ' + marker);
  }
  if (errors.length) {
    console.error('check-release: FAIL (' + label + '), ' + errors.length + ' ошибок:');
    for (const e of errors) console.error('  - ' + e);
    process.exit(1);
  }
  console.log('check-release: OK (' + label + ', ' + tree.names.length + ' файлов, версия ' + version + ')');
}

const args = process.argv.slice(2);
if (args[0] === '--zip') {
  const buf = readFileSync(args[1]);
  run(readZip(buf), 'zip ' + args[1]);
} else {
  const dir = args[0] || '.';
  if (!existsSync(dir)) { console.error('check-release: нет каталога ' + dir); process.exit(1); }
  run(readTree(dir), 'каталог ' + dir);
}
