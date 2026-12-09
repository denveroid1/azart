#!/bin/sh
# AZart release. The archive is built ONLY with git archive from a clean HEAD,
# then verified by scripts/check-release.mjs. Manual ZIP creation is PROHIBITED:
# in 12.8.3 it included old code, and in 12.9.0 it omitted supabase.sql.
# Usage: npm run release (or: sh scripts/release.sh)
set -eu
cd "$(dirname "$0")/.."
command -v git >/dev/null || { echo "release: git is required"; exit 1; }
git rev-parse --is-inside-work-tree >/dev/null || { echo "release: not a git repository"; exit 1; }
test -z "$(git status --porcelain)" || { echo "release: there are uncommitted changes — commit first"; git status --porcelain; exit 1; }
VERSION=$(sed -n "s/.*APP_VERSION = '\([^']*\)'.*/\1/p" src/version.ts | head -n 1)
test -n "$VERSION" || { echo "release: APP_VERSION not found in src/version.ts"; exit 1; }
OUT="AZart-v$VERSION.zip"
git archive -o "$OUT" HEAD
node scripts/check-release.mjs --zip "$OUT" || { rm -f "$OUT"; exit 1; }
echo "release: $OUT OK"
