// prebuild: the Supabase host in public/_headers (CSP) must match VITE_SUPABASE_URL.
// Otherwise, the browser silently blocks both the API and images.
// Check process.env FIRST: on Cloudflare/CI, variables are configured
// as build settings, and there is no .env file there. Fallbacks are .env files in Vite's
// production-build priority order: .env.production, .env.local, .env.
// If none are present, print a warning only; do not fail the build (demo mode without keys).
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let raw = (process.env.VITE_SUPABASE_URL || '').trim();
if (!raw) {
  for (const name of ['.env.production', '.env.local', '.env']) {
    const envPath = join(root, name);
    if (!existsSync(envPath)) continue;
    const env = readFileSync(envPath, 'utf8');
    const m = env.match(/^VITE_SUPABASE_URL\s*=\s*(.+)\s*$/m);
    if (m) {
      raw = m[1].trim().replace(/^['"]|['"]$/g, '');
      break;
    }
  }
}
if (!raw) {
  console.warn(
    '[check-csp-host] VITE_SUPABASE_URL не задан ни в окружении, ни в .env-файлах — проверка пропущена',
  );
  process.exit(0);
}
let host;
try {
  host = new URL(raw).hostname;
} catch {
  console.error(`[check-csp-host] VITE_SUPABASE_URL не URL: ${raw}`);
  process.exit(1);
}
const headers = readFileSync(join(root, 'public', '_headers'), 'utf8');
if (!headers.includes(host)) {
  console.error(
    `[check-csp-host] Хост ${host} из VITE_SUPABASE_URL отсутствует в public/_headers (CSP). Обнови _headers.`,
  );
  process.exit(1);
}
console.log(`[check-csp-host] OK: ${host} есть в public/_headers`);
