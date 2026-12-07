#!/bin/sh
# Релиз AZart. Архив собирается ТОЛЬКО через git archive из чистого HEAD,
# затем проверяется scripts/check-release.mjs. Ручная сборка zip ЗАПРЕЩЕНА:
# в 12.8.3 она подложила в архив старый код, в 12.9.0 — потеряла supabase.sql.
# Использование: npm run release   (или: sh scripts/release.sh)
set -eu
cd "$(dirname "$0")/.."
command -v git >/dev/null || { echo "release: нужен git"; exit 1; }
git rev-parse --is-inside-work-tree >/dev/null || { echo "release: не git-репозиторий"; exit 1; }
test -z "$(git status --porcelain)" || { echo "release: есть незакоммиченные изменения — сначала commit"; git status --porcelain; exit 1; }
VERSION=$(sed -n "s/.*APP_VERSION = '\([^']*\)'.*/\1/p" src/version.ts | head -n 1)
test -n "$VERSION" || { echo "release: не нашёл APP_VERSION в src/version.ts"; exit 1; }
OUT="AZart-v$VERSION.zip"
git archive -o "$OUT" HEAD
node scripts/check-release.mjs --zip "$OUT" || { rm -f "$OUT"; exit 1; }
echo "release: $OUT OK"
